import type { Env } from '../env';
import { sendLineMessage } from './line';
import { sendMail } from './mail';

export interface NotifySummary {
  email: { sent: number; mock: number; failed: number; skipped: number };
  line: { sent: number; mock: number; failed: number; skipped: number };
}

function formatJstDateTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export async function notifyMembers(
  env: Env,
  options: {
    memberIds: string[];
    channels: ('email' | 'line')[];
    purpose: string;
    subject: string;
    message: string;
  },
): Promise<NotifySummary> {
  const summary: NotifySummary = {
    email: { sent: 0, mock: 0, failed: 0, skipped: 0 },
    line: { sent: 0, mock: 0, failed: 0, skipped: 0 },
  };

  for (const memberId of options.memberIds) {
    const user = await env.DB.prepare(
      'SELECT id, name, nickname, email, notify_email, notify_line FROM users WHERE id = ?',
    )
      .bind(memberId)
      .first<{
        id: string;
        name: string;
        nickname: string | null;
        email: string | null;
        notify_email: number | null;
        notify_line: number | null;
      }>();
    if (!user) continue;

    if (options.channels.includes('email')) {
      if (!user.email || user.notify_email === 0) {
        summary.email.skipped++;
      } else {
        const res = await sendMail(env, {
          recipientUserId: user.id,
          to: user.email,
          subject: options.subject,
          text: options.message,
          purpose: options.purpose,
        });
        summary.email[res.status]++;
      }
    }

    if (options.channels.includes('line')) {
      const identity = await env.DB.prepare(
        "SELECT provider_user_id FROM user_identities WHERE user_id = ? AND provider = 'line' LIMIT 1",
      )
        .bind(user.id)
        .first<{ provider_user_id: string }>();

      if (!identity || user.notify_line === 0) {
        summary.line.skipped++;
      } else {
        const res = await sendLineMessage(env, {
          recipientUserId: user.id,
          lineUserId: identity.provider_user_id,
          text: options.message,
          purpose: options.purpose,
        });
        summary.line[res.status]++;
      }
    }
  }

  return summary;
}

export async function sendEventReservationNotice(
  env: Env,
  params: {
    memberId: string;
    eventTitle: string;
    startAt: string;
    venue: string | null;
    status: 'reserved' | 'waitlisted';
  },
): Promise<void> {
  const statusLabel = params.status === 'waitlisted' ? 'キャンセル待ち' : 'ご予約完了';
  const venueLine = params.venue ? `\n会場：${params.venue}` : '';
  const when = formatJstDateTime(params.startAt);
  const subject = `【WELL_KAZU】${statusLabel}：${params.eventTitle}`;
  const message = `${params.eventTitle} の${statusLabel}を受け付けました。\n\n日時：${when}${venueLine}\n\n当日お会いできるのを楽しみにしております。`;

  await notifyMembers(env, {
    memberIds: [params.memberId],
    channels: ['email', 'line'],
    purpose: params.status === 'waitlisted' ? 'event_waitlisted' : 'event_reserved',
    subject,
    message,
  });
}
