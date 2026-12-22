import type { Env } from '../env';
import { nowIso, uid } from '../lib/util';

export interface MailPayload {
  recipientUserId: string | null;
  to: string;
  subject: string;
  text: string;
  purpose: string;
}

export interface SendResult {
  status: 'sent' | 'mock' | 'failed';
  errorMessage?: string;
}

async function logNotification(
  db: D1Database,
  payload: MailPayload,
  status: SendResult['status'],
  errorMessage?: string,
): Promise<void> {
  try {
    await db
      .prepare(
        `INSERT INTO notification_logs (id, recipient_user_id, channel, purpose, destination, subject, body, status, error_message, created_at)
         VALUES (?, ?, 'email', ?, ?, ?, ?, ?, ?, ?)`,
      )
      .bind(
        uid(),
        payload.recipientUserId,
        payload.purpose,
        payload.to,
        payload.subject,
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

export async function sendMail(env: Env, payload: MailPayload): Promise<SendResult> {
  const apiKey = env.RESEND_API_KEY?.trim();
  const from = env.MAIL_FROM?.trim() || 'WELL_KAZU <onboarding@resend.dev>';

  if (!apiKey) {
    await logNotification(env.DB, payload, 'mock');
    return { status: 'mock' };
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from,
        to: [payload.to],
        subject: payload.subject,
        text: payload.text,
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      const message = `Resend HTTP ${res.status}: ${errText.slice(0, 200)}`;
      await logNotification(env.DB, payload, 'failed', message);
      return { status: 'failed', errorMessage: message };
    }

    await logNotification(env.DB, payload, 'sent');
    return { status: 'sent' };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'メール送信に失敗しました';
    await logNotification(env.DB, payload, 'failed', message);
    return { status: 'failed', errorMessage: message };
  }
}
