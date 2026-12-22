import { Hono } from 'hono';
import { sendNotificationSchema } from '../../shared/schemas';
import type { AppEnv } from '../env';
import { requireTherapist } from '../lib/auth';
import { parseBody } from '../lib/util';
import { notifyMembers } from '../services/notify';

export const notificationRoutes = new Hono<AppEnv>();

notificationRoutes.post('/notifications/send', requireTherapist, async (c) => {
  const body = await parseBody(c, sendNotificationSchema);
  const subject = body.subject?.trim() || '【WELL_KAZU】お知らせ';
  const summary = await notifyMembers(c.env, {
    memberIds: body.memberIds,
    channels: body.channels,
    purpose: 'admin_message',
    subject,
    message: body.message,
  });
  return c.json({ data: summary });
});

notificationRoutes.get('/notifications/logs', requireTherapist, async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT id, recipient_user_id, channel, purpose, destination, subject, body, status, error_message, created_at
     FROM notification_logs
     ORDER BY created_at DESC
     LIMIT 50`,
  ).all<{
    id: string;
    recipient_user_id: string | null;
    channel: 'email' | 'line';
    purpose: string;
    destination: string | null;
    subject: string | null;
    body: string;
    status: 'sent' | 'mock' | 'failed' | 'skipped';
    error_message: string | null;
    created_at: string;
  }>();

  return c.json({
    data: rows.results.map((r) => ({
      id: r.id,
      recipientUserId: r.recipient_user_id,
      channel: r.channel,
      purpose: r.purpose,
      destination: r.destination,
      subject: r.subject,
      body: r.body,
      status: r.status,
      errorMessage: r.error_message,
      createdAt: r.created_at,
    })),
  });
});
