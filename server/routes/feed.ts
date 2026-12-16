import { Hono } from 'hono';
import type { AppEnv } from '../env';
import type { CheerStamp } from '../../shared/constants';
import { cheerInputSchema } from '../../shared/schemas';
import type { FeedPost } from '../../shared/types';
import { requireMember } from '../lib/auth';
import { nowIso, parseBody, uid } from '../lib/util';

export const feedRoutes = new Hono<AppEnv>();

feedRoutes.get('/feed', requireMember, async (c) => {
  const user = c.get('user');
  const since = new Date(Date.now() - 90 * 86400_000).toISOString();

  // 自分が参加したイベントの仲間（直近90日）＋自分
  const rows = await c.env.DB.prepare(
    `SELECT DISTINCT fp.id, fp.member_id, COALESCE(u.nickname, u.name) as nickname, fp.message, fp.streak_days, fp.created_at
     FROM feed_posts fp
     JOIN users u ON u.id = fp.member_id
     WHERE fp.member_id = ?
        OR fp.member_id IN (
          SELECT ep2.member_id
          FROM event_participants ep1
          JOIN event_participants ep2 ON ep2.event_id = ep1.event_id
          JOIN events e ON e.id = ep1.event_id
          WHERE ep1.member_id = ? AND ep1.status = 'attended' AND ep2.status = 'attended' AND e.start_at >= ?
        )
     ORDER BY fp.created_at DESC
     LIMIT 40`,
  )
    .bind(user.id, user.id, since)
    .all<{ id: string; member_id: string; nickname: string; message: string; streak_days: number; created_at: string }>();

  const postIds = rows.results.map((r) => r.id);
  const cheerRows =
    postIds.length > 0
      ? await c.env.DB.prepare(
          `SELECT post_id, from_member_id, stamp FROM cheers WHERE post_id IN (${postIds.map(() => '?').join(',')})`,
        )
          .bind(...postIds)
          .all<{ post_id: string; from_member_id: string; stamp: CheerStamp }>()
      : { results: [] };

  const posts: FeedPost[] = rows.results.map((r) => {
    const cheers: Record<CheerStamp, number> = { clap: 0, muscle: 0, flower: 0, fire: 0 };
    const myCheers: CheerStamp[] = [];
    for (const ch of cheerRows.results) {
      if (ch.post_id !== r.id) continue;
      cheers[ch.stamp] = (cheers[ch.stamp] ?? 0) + 1;
      if (ch.from_member_id === user.id && !myCheers.includes(ch.stamp)) {
        myCheers.push(ch.stamp);
      }
    }
    return {
      id: r.id,
      memberId: r.member_id,
      nickname: r.nickname,
      message: r.message,
      streakDays: r.streak_days,
      createdAt: r.created_at,
      isMine: r.member_id === user.id,
      cheers,
      myCheers,
    };
  });

  // 自分宛ての応援を既読にする
  await c.env.DB.prepare(
    `UPDATE cheers SET seen_at = ?
     WHERE seen_at IS NULL AND post_id IN (SELECT id FROM feed_posts WHERE member_id = ?)`,
  )
    .bind(nowIso(), user.id)
    .run();

  return c.json({ data: posts });
});

feedRoutes.post('/feed/:postId/cheers', requireMember, async (c) => {
  const user = c.get('user');
  const postId = c.req.param('postId');
  const body = await parseBody(c, cheerInputSchema);
  await c.env.DB.prepare(
    'INSERT OR IGNORE INTO cheers (id, post_id, from_member_id, stamp, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(uid(), postId, user.id, body.stamp, nowIso())
    .run();
  return c.json({ data: { ok: true } });
});

feedRoutes.delete('/feed/:postId/cheers/:stamp', requireMember, async (c) => {
  const user = c.get('user');
  await c.env.DB.prepare('DELETE FROM cheers WHERE post_id = ? AND from_member_id = ? AND stamp = ?')
    .bind(c.req.param('postId'), user.id, c.req.param('stamp'))
    .run();
  return c.json({ data: { ok: true } });
});
