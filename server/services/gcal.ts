import { z } from 'zod';
import type { Env } from '../env';

const tokenRespSchema = z.object({ access_token: z.string() });
const gcalEventRespSchema = z.object({ id: z.string() });

function base64UrlEncode(input: Uint8Array | string): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function pemToArrayBuffer(pem: string): ArrayBuffer {
  const normalized = pem.trim().replace(/^"|"$/g, '').replace(/\\n/g, '\n');
  const b64 = normalized
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes.buffer;
}

export function isGoogleCalendarConfigured(env: Env): boolean {
  return Boolean(
    env.GOOGLE_CALENDAR_ID?.trim() &&
      env.GOOGLE_SERVICE_ACCOUNT_EMAIL?.trim() &&
      env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY?.trim(),
  );
}

async function getAccessToken(env: Env): Promise<string> {
  const email = env.GOOGLE_SERVICE_ACCOUNT_EMAIL ?? '';
  const rawKey = env.GOOGLE_SERVICE_ACCOUNT_PRIVATE_KEY ?? '';
  const nowSec = Math.floor(Date.now() / 1000);

  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: email,
      scope: 'https://www.googleapis.com/auth/calendar.events',
      aud: 'https://oauth2.googleapis.com/token',
      iat: nowSec,
      exp: nowSec + 3600,
    }),
  );
  const unsigned = `${header}.${claim}`;

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    pemToArrayBuffer(rawKey),
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, new TextEncoder().encode(unsigned));
  const jwt = `${unsigned}.${base64UrlEncode(new Uint8Array(sig))}`;

  const resp = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });
  if (!resp.ok) {
    throw new Error(`Google OAuth failed: ${resp.status}`);
  }
  const parsed = tokenRespSchema.parse(await resp.json());
  return parsed.access_token;
}

export interface CalendarSyncPayload {
  title: string;
  description: string | null;
  venue: string | null;
  startAt: string;
  endAt: string;
  googleEventId: string | null;
}

/**
 * Googleカレンダーへイベントを作成・更新し、google_event_id を返す。
 * 環境変数が未設定の場合は null を返して静かにスキップする。
 */
export async function upsertGoogleCalendarEvent(env: Env, ev: CalendarSyncPayload): Promise<string | null> {
  if (!isGoogleCalendarConfigured(env)) return ev.googleEventId;
  const calendarId = encodeURIComponent(env.GOOGLE_CALENDAR_ID ?? '');
  const token = await getAccessToken(env);

  const body = {
    summary: ev.title,
    description: ev.description ?? undefined,
    location: ev.venue ?? undefined,
    start: { dateTime: ev.startAt, timeZone: 'Asia/Tokyo' },
    end: { dateTime: ev.endAt, timeZone: 'Asia/Tokyo' },
  };

  if (ev.googleEventId) {
    const res = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(ev.googleEventId)}`,
      {
        method: 'PATCH',
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      },
    );
    if (res.ok) {
      const parsed = gcalEventRespSchema.parse(await res.json());
      return parsed.id;
    }
    if (res.status !== 404) {
      throw new Error(`Google Calendar update failed: ${res.status}`);
    }
  }

  const createRes = await fetch(`https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events`, {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!createRes.ok) {
    throw new Error(`Google Calendar insert failed: ${createRes.status}`);
  }
  const created = gcalEventRespSchema.parse(await createRes.json());
  return created.id;
}

export async function deleteGoogleCalendarEvent(env: Env, googleEventId: string | null): Promise<void> {
  if (!googleEventId || !isGoogleCalendarConfigured(env)) return;
  const calendarId = encodeURIComponent(env.GOOGLE_CALENDAR_ID ?? '');
  const token = await getAccessToken(env);
  await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events/${encodeURIComponent(googleEventId)}`,
    {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    },
  );
}
