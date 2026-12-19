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

const gcalListSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string(),
        status: z.string().optional(),
        summary: z.string().optional(),
        description: z.string().optional(),
        location: z.string().optional(),
        updated: z.string().optional(),
        start: z
          .object({
            dateTime: z.string().optional(),
            date: z.string().optional(),
          })
          .optional(),
        end: z
          .object({
            dateTime: z.string().optional(),
            date: z.string().optional(),
          })
          .optional(),
      }),
    )
    .optional(),
});

function parseGoogleDateTime(
  dt: { dateTime?: string | undefined; date?: string | undefined } | undefined,
  fallbackHour: string,
): string | null {
  if (!dt) return null;
  if (dt.dateTime) {
    const d = new Date(dt.dateTime);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (dt.date) {
    const d = new Date(`${dt.date}T${fallbackHour}:00+09:00`);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

/**
 * GoogleカレンダーとアプリDBを双方向同期する。
 * 1) Google側で追加・変更・削除された予定をDBへ反映
 * 2) DB側で未同期(google_event_id IS NULL)の集団体操イベントをGoogle側へ登録
 */
export async function syncBidirectionalGoogleCalendar(
  env: Env,
  db: D1Database,
  generateId: () => string,
  generateToken: () => string,
): Promise<{ pulled: number; pushed: number }> {
  if (!isGoogleCalendarConfigured(env)) return { pulled: 0, pushed: 0 };
  const calendarId = encodeURIComponent(env.GOOGLE_CALENDAR_ID ?? '');
  const token = await getAccessToken(env);
  const now = new Date();
  const timeMin = new Date(now.getTime() - 180 * 86400_000).toISOString();
  const timeMax = new Date(now.getTime() + 365 * 86400_000).toISOString();

  const params = new URLSearchParams({
    singleEvents: 'true',
    showDeleted: 'true',
    maxResults: '250',
    timeMin,
    timeMax,
  });

  const listRes = await fetch(
    `https://www.googleapis.com/calendar/v3/calendars/${calendarId}/events?${params.toString()}`,
    { headers: { Authorization: `Bearer ${token}` } },
  );
  if (!listRes.ok) {
    throw new Error(`Google Calendar list failed: ${listRes.status}`);
  }
  const parsed = gcalListSchema.parse(await listRes.json());
  const items = parsed.items ?? [];

  let pulled = 0;
  const nowIsoStr = now.toISOString();

  for (const item of items) {
    const existing = await db
      .prepare('SELECT id, updated_at, status FROM events WHERE google_event_id = ?')
      .bind(item.id)
      .first<{ id: string; updated_at: string; status: string }>();

    if (item.status === 'cancelled') {
      if (existing && existing.status !== 'cancelled') {
        await db
          .prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?")
          .bind(item.updated ?? nowIsoStr, existing.id)
          .run();
        pulled++;
      }
      continue;
    }

    const startAt = parseGoogleDateTime(item.start, '10:00');
    const endAt = parseGoogleDateTime(item.end, '11:30');
    if (!startAt || !endAt) continue;

    const title = item.summary?.trim() || '無題のイベント';
    const description = item.description?.trim() || null;
    const venue = item.location?.trim() || null;

    if (!existing) {
      const evStatus = endAt < nowIsoStr ? 'completed' : 'scheduled';
      await db
        .prepare(
          `INSERT INTO events (id, therapist_id, type, title, description, venue, start_at, end_at, capacity, status, checkin_token, google_event_id, created_at, updated_at)
           VALUES (?, 't1', 'group', ?, ?, ?, ?, ?, 20, ?, ?, ?, ?, ?)`,
        )
        .bind(
          generateId(),
          title,
          description,
          venue,
          startAt,
          endAt,
          evStatus,
          generateToken(),
          item.id,
          item.updated ?? nowIsoStr,
          item.updated ?? nowIsoStr,
        )
        .run();
      pulled++;
    } else if (item.updated && item.updated > existing.updated_at) {
      await db
        .prepare(
          'UPDATE events SET title = ?, description = ?, venue = ?, start_at = ?, end_at = ?, updated_at = ? WHERE id = ?',
        )
        .bind(title, description, venue, startAt, endAt, item.updated, existing.id)
        .run();
      pulled++;
    }
  }

  // アプリ側で未連携の集団体操イベントをGoogle側へ登録
  const unsynced = await db
    .prepare(
      "SELECT id, title, description, venue, start_at, end_at FROM events WHERE type = 'group' AND status != 'cancelled' AND google_event_id IS NULL ORDER BY start_at ASC",
    )
    .all<{
      id: string;
      title: string;
      description: string | null;
      venue: string | null;
      start_at: string;
      end_at: string;
    }>();

  let pushed = 0;
  for (const ev of unsynced.results) {
    const gid = await upsertGoogleCalendarEvent(env, {
      title: ev.title,
      description: ev.description,
      venue: ev.venue,
      startAt: ev.start_at,
      endAt: ev.end_at,
      googleEventId: null,
    });
    if (gid) {
      await db.prepare('UPDATE events SET google_event_id = ? WHERE id = ?').bind(gid, ev.id).run();
      pushed++;
    }
  }

  return { pulled, pushed };
}
