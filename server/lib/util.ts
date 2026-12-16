import { HTTPException } from 'hono/http-exception';
import type { Context } from 'hono';
import type { z } from 'zod';

export const uid = (): string => crypto.randomUUID();
export const nowIso = (): string => new Date().toISOString();

/** JST の YYYY-MM-DD */
export function jstDate(d: Date = new Date()): string {
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

export function ageFrom(birth: string | null): number | null {
  if (!birth) return null;
  const today = jstDate();
  const by = Number(birth.slice(0, 4));
  const ty = Number(today.slice(0, 4));
  const before = today.slice(5) < birth.slice(5);
  return ty - by - (before ? 1 : 0);
}

export function fail(status: 400 | 401 | 403 | 404 | 409 | 422 | 500 | 502, code: string, message: string): never {
  throw new HTTPException(status, { res: Response.json({ error: { code, message } }, { status }) });
}

export async function parseBody<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    fail(400, 'invalid_json', 'リクエストの形式が正しくありません');
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    const msg = r.error.issues[0]?.message ?? '入力内容を確認してください';
    fail(422, 'validation_error', msg);
  }
  return r.data;
}

/** DB の JSON 文字列を安全にパース（壊れていればフォールバック） */
export function parseJson<S extends z.ZodType>(text: string | null | undefined, schema: S, fallback: z.infer<S>): z.infer<S> {
  if (!text) return fallback;
  try {
    const r = schema.safeParse(JSON.parse(text));
    return r.success ? r.data : fallback;
  } catch {
    return fallback;
  }
}

export function randomToken(bytes = 32): string {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return btoa(String.fromCharCode(...arr)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function mediaUrl(key: string | null): string | null {
  return key ? `/api/media/${encodeURIComponent(key)}` : null;
}
