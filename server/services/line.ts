import type { Env } from '../env';
import { nowIso, uid } from '../lib/util';

export interface LinePushPayload {
  recipientUserId: string | null;
  lineUserId: string;
  text: string;
  purpose: string;
}

export interface LineSendResult {
  status: 'sent' | 'mock' | 'failed';
  errorMessage?: string;
}

async function logLineNotification(
  db: D1Database,
  payload: LinePushPayload,
  status: LineSendResult['status'],
  errorMessage?: string,
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO notification_logs (id, recipient_user_id, channel, purpose, destination, subject, body, status, error_message, created_at)
         VALUES (?, ?, 'line', ?, ?, NULL, ?, ?, ?, ?)`,
      )
      .bind(
        uid(),
        payload.recipientUserId,
        payload.purpose,
        payload.lineUserId,
        payload.text,
        status,
        errorMessage ?? null,
        nowIso(),
      )
      .run();
  } catch {
    // ログ記録失敗時もアプリ本体を止めない
  }
}

export function getLineOfficialUrl(env: Env): string | null {
  const basicId = env.LINE_OFFICIAL_BASIC_ID?.trim();
  if (!basicId) return null;
  const normalized = basicId.startsWith('@') ? basicId : `@${basicId}`;
  return `https://line.me/R/ti/p/${encodeURIComponent(normalized)}`;
}

export async function sendLineMessage(env: Env, payload: LinePushPayload): Promise<LineSendResult> {
  const token = env.LINE_CHANNEL_ACCESS_TOKEN?.trim();

  if (!token) {
    await logLineNotification(env.DB, payload, 'mock');
    return { status: 'mock' };
  }

  try {
    const res = await fetch('https://api.line.me/v2/bot/message/push', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        to: payload.lineUserId,
        messages: [{ type: 'text', text: payload.text }],
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      const message = `LINE HTTP ${res.status}: ${errText.slice(0, 200)}`;
      await logLineNotification(env.DB, payload, 'failed', message);
      return { status: 'failed', errorMessage: message };
    }

    await logLineNotification(env.DB, payload, 'sent');
    return { status: 'sent' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'LINE送信に失敗しました';
    await logLineNotification(env.DB, payload, 'failed', message);
    return { status: 'failed', errorMessage: message };
  }
}
