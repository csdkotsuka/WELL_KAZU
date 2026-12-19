import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { getMe, issueSessionCookie, requireTherapist } from '../lib/auth';
import { fail, nowIso, parseBody, randomToken, uid } from '../lib/util';

export const passkeyRoutes = new Hono<AppEnv>();

const registerVerifySchema = z.object({
  challengeId: z.string().min(1),
  credentialId: z.string().min(1),
  publicKey: z.string().min(1),
  clientDataJSON: z.string().min(1),
  label: z.string().max(40).optional(),
});

const loginVerifySchema = z.object({
  challengeId: z.string().min(1),
  credentialId: z.string().min(1),
  clientDataJSON: z.string().min(1),
  authenticatorData: z.string().min(1),
  signature: z.string().min(1),
});

function b64urlToBytes(b64url: string): Uint8Array {
  const b64 = b64url.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64url.length + 3) % 4);
  const bin = atob(b64);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

function bytesToB64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/** ASN.1 DER 形式の ECDSA 署名を Web Crypto 用の 64byte (r||s) へ変換 */
function derToRaw(der: Uint8Array): Uint8Array {
  if (der[0] !== 0x30) throw new Error('Invalid DER signature');
  let offset = 2;
  if ((der[1] ?? 0) > 0x80) offset = 2 + ((der[1] ?? 0) - 0x80);
  if (der[offset] !== 0x02) throw new Error('Invalid DER r');
  const rLen = der[offset + 1] ?? 0;
  const rBytes = der.subarray(offset + 2, offset + 2 + rLen);
  offset = offset + 2 + rLen;
  if (der[offset] !== 0x02) throw new Error('Invalid DER s');
  const sLen = der[offset + 1] ?? 0;
  const sBytes = der.subarray(offset + 2, offset + 2 + sLen);

  const raw = new Uint8Array(64);
  const rTrim = rBytes.length > 32 ? rBytes.subarray(rBytes.length - 32) : rBytes;
  const sTrim = sBytes.length > 32 ? sBytes.subarray(sBytes.length - 32) : sBytes;
  raw.set(rTrim, 32 - rTrim.length);
  raw.set(sTrim, 64 - sTrim.length);
  return raw;
}

function getRpId(reqUrl: string): string {
  return new URL(reqUrl).hostname;
}

async function consumeChallenge(db: D1Database, challengeId: string): Promise<string> {
  const row = await db
    .prepare('SELECT challenge, expires_at FROM webauthn_challenges WHERE id = ?')
    .bind(challengeId)
    .first<{ challenge: string; expires_at: string }>();
  if (!row) fail(400, 'invalid_challenge', '認証セッションが見つかりません。もう一度お試しください');
  await db.prepare('DELETE FROM webauthn_challenges WHERE id = ?').bind(challengeId).run();
  if (row.expires_at < nowIso()) fail(400, 'expired_challenge', '認証の有効期限が切れました');
  return row.challenge;
}

passkeyRoutes.get('/auth/passkeys', requireTherapist, async (c) => {
  const user = c.get('user');
  const rows = await c.env.DB.prepare(
    'SELECT id, label, created_at FROM passkeys WHERE user_id = ? ORDER BY created_at DESC',
  )
    .bind(user.id)
    .all<{ id: string; label: string | null; created_at: string }>();
  return c.json({ data: rows.results });
});

passkeyRoutes.delete('/auth/passkeys/:id', requireTherapist, async (c) => {
  const user = c.get('user');
  await c.env.DB.prepare('DELETE FROM passkeys WHERE id = ? AND user_id = ?')
    .bind(c.req.param('id'), user.id)
    .run();
  return c.json({ data: { ok: true } });
});

passkeyRoutes.post('/auth/passkey/register/options', requireTherapist, async (c) => {
  const user = c.get('user');
  const uRow = await c.env.DB.prepare('SELECT login_id, name FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ login_id: string | null; name: string }>();
  const challengeId = uid();
  const challenge = randomToken(32);
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();

  await c.env.DB.prepare('INSERT INTO webauthn_challenges (id, challenge, user_id, expires_at) VALUES (?, ?, ?, ?)')
    .bind(challengeId, challenge, user.id, expiresAt)
    .run();

  const existing = await c.env.DB.prepare('SELECT id FROM passkeys WHERE user_id = ?')
    .bind(user.id)
    .all<{ id: string }>();

  return c.json({
    data: {
      challengeId,
      options: {
        challenge,
        rp: { name: 'WELL_KAZU', id: getRpId(c.req.url) },
        user: {
          id: bytesToB64url(new TextEncoder().encode(user.id)),
          name: uRow?.login_id ?? uRow?.name ?? 'therapist',
          displayName: uRow?.name ?? '管理者',
        },
        pubKeyCredParams: [{ type: 'public-key', alg: -7 }],
        authenticatorSelection: { residentKey: 'required', userVerification: 'preferred' },
        excludeCredentials: existing.results.map((r) => ({ id: r.id, type: 'public-key' })),
        timeout: 60000,
      },
    },
  });
});

passkeyRoutes.post('/auth/passkey/register/verify', requireTherapist, async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, registerVerifySchema);
  const expectedChallenge = await consumeChallenge(c.env.DB, body.challengeId);

  const clientData = JSON.parse(new TextDecoder().decode(b64urlToBytes(body.clientDataJSON))) as {
    type?: string;
    challenge?: string;
    origin?: string;
  };
  if (clientData.type !== 'webauthn.create' || clientData.challenge !== expectedChallenge) {
    fail(400, 'invalid_client_data', 'Passkeyの登録検証に失敗しました');
  }
  const reqOrigin = new URL(c.req.url).origin;
  if (clientData.origin !== reqOrigin) {
    fail(400, 'invalid_origin', 'オリジンが一致しません');
  }

  const ua = c.req.header('user-agent') ?? '';
  const defaultLabel = ua.includes('iPhone')
    ? 'iPhone Passkey'
    : ua.includes('Mac')
      ? 'Mac Passkey'
      : ua.includes('Android')
        ? 'Android Passkey'
        : '端末 Passkey';

  await c.env.DB.prepare(
    'INSERT OR REPLACE INTO passkeys (id, user_id, public_key, counter, label, created_at) VALUES (?, ?, ?, 0, ?, ?)',
  )
    .bind(body.credentialId, user.id, body.publicKey, body.label || defaultLabel, nowIso())
    .run();

  return c.json({ data: { id: body.credentialId } }, 201);
});

passkeyRoutes.post('/auth/passkey/login/options', async (c) => {
  const challengeId = uid();
  const challenge = randomToken(32);
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();

  await c.env.DB.prepare('INSERT INTO webauthn_challenges (id, challenge, user_id, expires_at) VALUES (?, ?, NULL, ?)')
    .bind(challengeId, challenge, expiresAt)
    .run();

  return c.json({
    data: {
      challengeId,
      options: {
        challenge,
        rpId: getRpId(c.req.url),
        userVerification: 'preferred',
        timeout: 60000,
      },
    },
  });
});

passkeyRoutes.post('/auth/passkey/login/verify', async (c) => {
  const body = await parseBody(c, loginVerifySchema);
  const expectedChallenge = await consumeChallenge(c.env.DB, body.challengeId);

  const row = await c.env.DB.prepare('SELECT id, user_id, public_key FROM passkeys WHERE id = ?')
    .bind(body.credentialId)
    .first<{ id: string; user_id: string; public_key: string }>();
  if (!row) fail(401, 'unknown_passkey', 'この端末のPasskeyはまだ登録されていません');

  const clientDataBytes = b64urlToBytes(body.clientDataJSON);
  const clientData = JSON.parse(new TextDecoder().decode(clientDataBytes)) as {
    type?: string;
    challenge?: string;
    origin?: string;
  };
  if (clientData.type !== 'webauthn.get' || clientData.challenge !== expectedChallenge) {
    fail(401, 'invalid_challenge', 'Passkeyの認証チャレンジが一致しません');
  }
  if (clientData.origin !== new URL(c.req.url).origin) {
    fail(401, 'invalid_origin', 'オリジンが一致しません');
  }

  const authData = b64urlToBytes(body.authenticatorData);
  const expectedRpHash = new Uint8Array(
    await crypto.subtle.digest('SHA-256', new TextEncoder().encode(getRpId(c.req.url))),
  );
  const actualRpHash = authData.subarray(0, 32);
  if (expectedRpHash.some((b, i) => actualRpHash[i] !== b)) {
    fail(401, 'invalid_rpid', 'RP ID が一致しません');
  }
  // UP (User Present) フラグ確認
  if (((authData[32] ?? 0) & 0x01) === 0) {
    fail(401, 'user_not_present', '本人確認が完了していません');
  }

  const clientDataHash = new Uint8Array(await crypto.subtle.digest('SHA-256', clientDataBytes));
  const signedData = new Uint8Array(authData.length + clientDataHash.length);
  signedData.set(authData, 0);
  signedData.set(clientDataHash, authData.length);

  const key = await crypto.subtle.importKey(
    'spki',
    b64urlToBytes(row.public_key),
    { name: 'ECDSA', namedCurve: 'P-256' },
    false,
    ['verify'],
  );
  const rawSig = derToRaw(b64urlToBytes(body.signature));
  const ok = await crypto.subtle.verify({ name: 'ECDSA', hash: 'SHA-256' }, key, rawSig, signedData);
  if (!ok) fail(401, 'invalid_signature', 'Passkeyの署名検証に失敗しました');

  await issueSessionCookie(c, { id: row.user_id, role: 'therapist' });
  const me = await getMe(c.env.DB, row.user_id);
  return c.json({ data: me });
});
