import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { sign, verify } from 'hono/jwt';
import { createMiddleware } from 'hono/factory';
import type { Context } from 'hono';
import type { AppEnv, Env, SessionUser } from '../env';
import { DEVICE_COOKIE, SESSION_COOKIE } from '../../shared/constants';
import type { Me, Role } from '../../shared/types';
import { fail, nowIso, randomToken, sha256, uid } from './util';

const SESSION_DAYS = 14;
const DEVICE_DAYS = 365;

function sessionSecret(env: Env): string {
  return env.SESSION_SECRET || 'dev-insecure-session-secret-change-me';
}

function isSecureReq(c: Context): boolean {
  return new URL(c.req.url).protocol === 'https:';
}

export async function verifyPassword(password: string, stored: string | null): Promise<boolean> {
  if (!stored) return false;
  const parts = stored.split('$');
  if (parts.length !== 4 || parts[0] !== 'pbkdf2') return false;
  const iter = Number(parts[1]);
  const saltB64 = parts[2];
  const hashB64 = parts[3];
  if (!iter || !saltB64 || !hashB64) return false;

  const salt = Uint8Array.from(atob(saltB64), (ch) => ch.charCodeAt(0));
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: iter, hash: 'SHA-256' }, key, 256);
  const actual = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return actual === hashB64;
}

const PBKDF2_ITERATIONS = 100_000;

export async function hashPassword(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: PBKDF2_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  const saltB64 = btoa(String.fromCharCode(...salt));
  const hashB64 = btoa(String.fromCharCode(...new Uint8Array(bits)));
  return `pbkdf2$${PBKDF2_ITERATIONS}$${saltB64}$${hashB64}`;
}

export function getAppBaseUrl(env: Env, reqUrl: string): string {
  const configured = env.APP_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, '');
  return new URL(reqUrl).origin;
}

export async function issueSessionCookie(c: Context<AppEnv>, user: SessionUser): Promise<void> {
  const exp = Math.floor(Date.now() / 1000) + SESSION_DAYS * 86400;
  const token = await sign({ sub: user.id, role: user.role, exp }, sessionSecret(c.env), 'HS256');
  setCookie(c, SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureReq(c),
    path: '/',
    maxAge: SESSION_DAYS * 86400,
  });
}

export async function issueDeviceCookie(c: Context<AppEnv>, memberId: string): Promise<void> {
  const raw = randomToken(32);
  const hash = await sha256(raw);
  const now = nowIso();
  const ua = c.req.header('user-agent') ?? '';
  const label = ua.includes('iPhone')
    ? 'iPhone'
    : ua.includes('Android')
      ? 'Android'
      : ua.includes('iPad')
        ? 'iPad'
        : 'ブラウザ端末';

  await c.env.DB.prepare(
    'INSERT INTO member_devices (id, member_id, token_hash, label, created_at, last_used_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(uid(), memberId, hash, label, now, now)
    .run();

  setCookie(c, DEVICE_COOKIE, raw, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureReq(c),
    path: '/',
    maxAge: DEVICE_DAYS * 86400,
  });
}

export function clearAuthCookies(c: Context): void {
  deleteCookie(c, SESSION_COOKIE, { path: '/' });
}

export async function resolveSessionUser(c: Context<AppEnv>): Promise<SessionUser | null> {
  const tok = getCookie(c, SESSION_COOKIE);
  if (tok) {
    try {
      const payload = await verify(tok, sessionSecret(c.env), 'HS256');
      if (typeof payload.sub === 'string' && (payload.role === 'therapist' || payload.role === 'member')) {
        return { id: payload.sub, role: payload.role };
      }
    } catch {
      // セッション期限切れ等は端末Cookieへフォールバック
    }
  }

  const devTok = getCookie(c, DEVICE_COOKIE);
  if (devTok) {
    const hash = await sha256(devTok);
    const row = await c.env.DB.prepare(
      'SELECT d.id as device_id, u.id as user_id FROM member_devices d JOIN users u ON u.id = d.member_id WHERE d.token_hash = ? AND d.revoked_at IS NULL AND u.role = ?',
    )
      .bind(hash, 'member')
      .first<{ device_id: string; user_id: string }>();
    if (row) {
      await c.env.DB.prepare('UPDATE member_devices SET last_used_at = ? WHERE id = ?').bind(nowIso(), row.device_id).run();
      const user: SessionUser = { id: row.user_id, role: 'member' };
      await issueSessionCookie(c, user);
      return user;
    }
  }
  return null;
}

export const requireAuth = createMiddleware<AppEnv>(async (c, next) => {
  const user = await resolveSessionUser(c);
  if (!user) fail(401, 'unauthorized', 'ログインが必要です');
  c.set('user', user);
  await next();
});

export function requireRole(role: Role) {
  return createMiddleware<AppEnv>(async (c, next) => {
    const user = await resolveSessionUser(c);
    if (!user) fail(401, 'unauthorized', 'ログインが必要です');
    if (user.role !== role) fail(403, 'forbidden', 'この操作の権限がありません');
    c.set('user', user);
    await next();
  });
}

export const requireTherapist = requireRole('therapist');
export const requireMember = requireRole('member');

export async function getMe(db: D1Database, userId: string): Promise<Me | null> {
  type UserMeRow = {
    id: string;
    role: Role;
    name: string;
    nickname: string | null;
    member_code: string | null;
    email: string | null;
    password_hash: string | null;
    font_scale: 'normal' | 'large' | 'xlarge';
    notify_email: number | null;
    notify_line: number | null;
  };

  let row: UserMeRow | null = null;
  try {
    row = await db
      .prepare(
        'SELECT id, role, name, nickname, member_code, email, password_hash, font_scale, notify_email, notify_line FROM users WHERE id = ?',
      )
      .bind(userId)
      .first<UserMeRow>();
  } catch {
    // 0013 マイグレーション未適用時のフォールバック（管理者ログイン・Passkeyを止めない）
    const legacy = await db
      .prepare('SELECT id, role, name, nickname, member_code, email, password_hash, font_scale FROM users WHERE id = ?')
      .bind(userId)
      .first<Omit<UserMeRow, 'notify_email' | 'notify_line'>>();
    if (legacy) {
      row = { ...legacy, notify_email: 1, notify_line: 1 };
    }
  }
  if (!row) return null;

  const authProviders: ('line' | 'google' | 'email')[] = [];
  if (row.password_hash) authProviders.push('email');
  try {
    const idRows = await db
      .prepare('SELECT provider FROM user_identities WHERE user_id = ?')
      .bind(row.id)
      .all<{ provider: 'line' | 'google' }>();
    for (const r of idRows.results) {
      if (!authProviders.includes(r.provider)) authProviders.push(r.provider);
    }
  } catch {
    // マイグレーション未適用時は無視
  }

  let hasPersonal = row.role === 'therapist';
  let unreadCommunityCount = 0;
  if (row.role === 'member') {
    const p = await db
      .prepare(
        `SELECT 1 FROM event_participants ep
         JOIN events e ON e.id = ep.event_id
         WHERE ep.member_id = ?
           AND e.type = 'personal'
           AND ep.status != 'cancelled'
           AND e.status != 'cancelled'
         LIMIT 1`,
      )
      .bind(row.id)
      .first();
    hasPersonal = Boolean(p);

    try {
      const c1 = await db
        .prepare(
          `SELECT COUNT(*) as cnt FROM cheers ch
           JOIN feed_posts fp ON fp.id = ch.post_id
           WHERE fp.member_id = ? AND ch.from_member_id != ? AND ch.seen_at IS NULL`,
        )
        .bind(row.id, row.id)
        .first<{ cnt: number }>();
      const c2 = await db
        .prepare(
          `SELECT COUNT(*) as cnt FROM feed_comments fc
           JOIN feed_posts fp ON fp.id = fc.post_id
           WHERE fp.member_id = ? AND fc.sender_id != ? AND fc.seen_at IS NULL`,
        )
        .bind(row.id, row.id)
        .first<{ cnt: number }>();
      unreadCommunityCount = (c1?.cnt ?? 0) + (c2?.cnt ?? 0);
    } catch {
      unreadCommunityCount = 0;
    }
  }

  return {
    id: row.id,
    role: row.role,
    name: row.name,
    nickname: row.nickname,
    memberCode: row.member_code,
    email: row.email,
    fontScale: row.font_scale,
    hasPersonal,
    unreadCommunityCount,
    authProviders,
    notifyEmail: row.notify_email !== 0,
    notifyLine: row.notify_line !== 0,
  };
}

export async function generateUniqueMemberCode(db: D1Database): Promise<string> {
  for (let i = 0; i < 10; i++) {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    const num = ((arr[0] ?? 0) % 9000) + 1000;
    const code = `WL-${num}`;
    const exists = await db.prepare('SELECT 1 FROM users WHERE member_code = ?').bind(code).first();
    if (!exists) return code;
  }
  return `WL-${Date.now().toString().slice(-4)}`;
}
