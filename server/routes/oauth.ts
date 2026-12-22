import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { getAppBaseUrl, issueDeviceCookie, issueSessionCookie, resolveSessionUser } from '../lib/auth';
import { nowIso, randomToken, uid } from '../lib/util';

export const oauthRoutes = new Hono<AppEnv>();

const OAUTH_STATE_COOKIE = 'wl_oauth_state';
const OAUTH_VERIFIER_COOKIE = 'wl_oauth_verifier';

const lineTokenSchema = z.object({
  access_token: z.string(),
  id_token: z.string().optional(),
});

const lineProfileSchema = z.object({
  userId: z.string().min(1),
  displayName: z.string().optional(),
});

const googleTokenSchema = z.object({
  access_token: z.string(),
  id_token: z.string().optional(),
});

const googleUserInfoSchema = z.object({
  sub: z.string().min(1),
  name: z.string().optional(),
  email: z.string().email().optional(),
  email_verified: z.boolean().optional(),
});

function isSecureReq(c: Context): boolean {
  return new URL(c.req.url).protocol === 'https:';
}

function redirectToLoginError(c: Context, msg: string) {
  const url = `/login?oauth_error=${encodeURIComponent(msg)}`;
  return c.redirect(url, 302);
}

async function sha256Base64Url(value: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  const bytes = new Uint8Array(buf);
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function finishMemberOAuth(
  c: Context<AppEnv>,
  provider: 'line' | 'google',
  profile: { providerUserId: string; displayName: string; email: string | null },
) {
  // 既にログイン中の会員がいる場合はアカウント連携として扱う
  const currentUser = await resolveSessionUser(c);
  const existingIdentity = await c.env.DB.prepare(
    'SELECT user_id FROM user_identities WHERE provider = ? AND provider_user_id = ?',
  )
    .bind(provider, profile.providerUserId)
    .first<{ user_id: string }>();

  if (existingIdentity) {
    const member = await c.env.DB.prepare("SELECT id, role FROM users WHERE id = ?")
      .bind(existingIdentity.user_id)
      .first<{ id: string; role: 'member' | 'therapist' }>();
    if (!member || member.role !== 'member') {
      return redirectToLoginError(c, 'このアカウントではログインできません');
    }
    await issueDeviceCookie(c, member.id);
    await issueSessionCookie(c, { id: member.id, role: 'member' });
    return c.redirect('/m', 302);
  }

  const now = nowIso();
  if (currentUser && currentUser.role === 'member') {
    await c.env.DB.prepare(
      'INSERT INTO user_identities (id, user_id, provider, provider_user_id, email, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    )
      .bind(uid(), currentUser.id, provider, profile.providerUserId, profile.email, now)
      .run();
    if (profile.email) {
      const taken = await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ? AND id != ?')
        .bind(profile.email, currentUser.id)
        .first();
      if (!taken) {
        await c.env.DB.prepare('UPDATE users SET email = COALESCE(email, ?), updated_at = ? WHERE id = ?')
          .bind(profile.email, now, currentUser.id)
          .run();
      }
    }
    return c.redirect('/m/me', 302);
  }

  // 初回SNSログインはUUID軸で新規会員を作成（既存メール重複時はusers.emailをnullにして衝突回避）
  const memberId = uid();
  let safeEmail: string | null = profile.email ? profile.email.trim().toLowerCase() : null;
  if (safeEmail) {
    const exists = await c.env.DB.prepare('SELECT 1 FROM users WHERE email = ?').bind(safeEmail).first();
    if (exists) safeEmail = null;
  }
  const cleanName = profile.displayName.trim().slice(0, 40) || '参加者';
  const nickname = cleanName.slice(0, 20);

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO users (id, role, name, nickname, email, font_scale, notify_email, notify_line, created_at, updated_at)
       VALUES (?, 'member', ?, ?, ?, 'normal', 1, 1, ?, ?)`,
    ).bind(memberId, cleanName, nickname, safeEmail, now, now),
    c.env.DB.prepare('INSERT INTO member_profiles (user_id) VALUES (?)').bind(memberId),
    c.env.DB.prepare(
      'INSERT INTO user_identities (id, user_id, provider, provider_user_id, email, created_at) VALUES (?, ?, ?, ?, ?, ?)',
    ).bind(uid(), memberId, provider, profile.providerUserId, profile.email, now),
  ]);

  await issueDeviceCookie(c, memberId);
  await issueSessionCookie(c, { id: memberId, role: 'member' });
  return c.redirect('/m', 302);
}

// ---------- LINE ログイン ----------
oauthRoutes.get('/auth/oauth/line/start', (c) => {
  const clientId = c.env.LINE_CHANNEL_ID?.trim();
  if (!clientId || !c.env.LINE_CHANNEL_SECRET?.trim()) {
    return redirectToLoginError(c, 'LINEログインは現在準備中です（管理者設定待ち）');
  }

  const state = randomToken(16);
  const redirectUri = `${getAppBaseUrl(c.env, c.req.url)}/api/auth/oauth/line/callback`;
  setCookie(c, OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'Lax',
    secure: isSecureReq(c),
    path: '/',
    maxAge: 600,
  });

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    state,
    scope: 'profile openid email',
    bot_prompt: 'normal',
  });
  return c.redirect(`https://access.line.me/oauth2/v2.1/authorize?${params.toString()}`, 302);
});

oauthRoutes.get('/auth/oauth/line/callback', async (c) => {
  const error = c.req.query('error');
  if (error) return redirectToLoginError(c, 'LINEログインがキャンセルされました');

  const code = c.req.query('code');
  const state = c.req.query('state');
  const savedState = getCookie(c, OAUTH_STATE_COOKIE);
  deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/' });

  if (!code || !state || !savedState || state !== savedState) {
    return redirectToLoginError(c, '認証の確認に失敗しました。もう一度お試しください');
  }

  const clientId = c.env.LINE_CHANNEL_ID?.trim();
  const clientSecret = c.env.LINE_CHANNEL_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectToLoginError(c, 'LINEログインが未設定です');
  }

  const redirectUri = `${getAppBaseUrl(c.env, c.req.url)}/api/auth/oauth/line/callback`;
  const tokenRes = await fetch('https://api.line.me/oauth2/v2.1/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
    }),
  });
  if (!tokenRes.ok) {
    return redirectToLoginError(c, 'LINE認証トークンの取得に失敗しました');
  }
  const tokenParsed = lineTokenSchema.safeParse(await tokenRes.json());
  if (!tokenParsed.success) {
    return redirectToLoginError(c, 'LINE認証レスポンスの解析に失敗しました');
  }

  const profileRes = await fetch('https://api.line.me/v2/profile', {
    headers: { Authorization: `Bearer ${tokenParsed.data.access_token}` },
  });
  if (!profileRes.ok) {
    return redirectToLoginError(c, 'LINEプロフィールの取得に失敗しました');
  }
  const profileParsed = lineProfileSchema.safeParse(await profileRes.json());
  if (!profileParsed.success) {
    return redirectToLoginError(c, 'LINEプロフィール情報の解析に失敗しました');
  }

  return finishMemberOAuth(c, 'line', {
    providerUserId: profileParsed.data.userId,
    displayName: profileParsed.data.displayName ?? 'LINEユーザー',
    email: null,
  });
});

// ---------- Google ログイン ----------
oauthRoutes.get('/auth/oauth/google/start', async (c) => {
  const clientId = c.env.GOOGLE_CLIENT_ID?.trim();
  if (!clientId || !c.env.GOOGLE_CLIENT_SECRET?.trim()) {
    return redirectToLoginError(c, 'Googleログインは現在準備中です（管理者設定待ち）');
  }

  const state = randomToken(16);
  const verifier = randomToken(32);
  const challenge = await sha256Base64Url(verifier);
  const redirectUri = `${getAppBaseUrl(c.env, c.req.url)}/api/auth/oauth/google/callback`;
  const secure = isSecureReq(c);

  setCookie(c, OAUTH_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    path: '/',
    maxAge: 600,
  });
  setCookie(c, OAUTH_VERIFIER_COOKIE, verifier, {
    httpOnly: true,
    sameSite: 'Lax',
    secure,
    path: '/',
    maxAge: 600,
  });

  const params = new URLSearchParams({
    response_type: 'code',
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    prompt: 'select_account',
  });
  return c.redirect(`https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`, 302);
});

oauthRoutes.get('/auth/oauth/google/callback', async (c) => {
  const error = c.req.query('error');
  if (error) return redirectToLoginError(c, 'Googleログインがキャンセルされました');

  const code = c.req.query('code');
  const state = c.req.query('state');
  const savedState = getCookie(c, OAUTH_STATE_COOKIE);
  const verifier = getCookie(c, OAUTH_VERIFIER_COOKIE);
  deleteCookie(c, OAUTH_STATE_COOKIE, { path: '/' });
  deleteCookie(c, OAUTH_VERIFIER_COOKIE, { path: '/' });

  if (!code || !state || !savedState || state !== savedState || !verifier) {
    return redirectToLoginError(c, '認証の確認に失敗しました。もう一度お試しください');
  }

  const clientId = c.env.GOOGLE_CLIENT_ID?.trim();
  const clientSecret = c.env.GOOGLE_CLIENT_SECRET?.trim();
  if (!clientId || !clientSecret) {
    return redirectToLoginError(c, 'Googleログインが未設定です');
  }

  const redirectUri = `${getAppBaseUrl(c.env, c.req.url)}/api/auth/oauth/google/callback`;
  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      client_id: clientId,
      client_secret: clientSecret,
      code_verifier: verifier,
    }),
  });
  if (!tokenRes.ok) {
    return redirectToLoginError(c, 'Google認証トークンの取得に失敗しました');
  }
  const tokenParsed = googleTokenSchema.safeParse(await tokenRes.json());
  if (!tokenParsed.success) {
    return redirectToLoginError(c, 'Google認証レスポンスの解析に失敗しました');
  }

  const infoRes = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
    headers: { Authorization: `Bearer ${tokenParsed.data.access_token}` },
  });
  if (!infoRes.ok) {
    return redirectToLoginError(c, 'Googleプロフィール情報の取得に失敗しました');
  }
  const infoParsed = googleUserInfoSchema.safeParse(await infoRes.json());
  if (!infoParsed.success) {
    return redirectToLoginError(c, 'Googleプロフィール情報の解析に失敗しました');
  }

  return finishMemberOAuth(c, 'google', {
    providerUserId: infoParsed.data.sub,
    displayName: infoParsed.data.name ?? 'Googleユーザー',
    email: infoParsed.data.email ?? null,
  });
});
