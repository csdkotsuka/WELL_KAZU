import { Hono } from 'hono';
import type { AppEnv } from '../env';
import type { CheerStamp } from '../../shared/constants';
import { chatMessageInputSchema, cheerInputSchema, feedCommentInputSchema } from '../../shared/schemas';
import type { ChatMessage, ChatRoom, FeedComment, FeedPost, Role } from '../../shared/types';
import { requireAuth, requireMember } from '../lib/auth';
import { fail, nowIso, parseBody, uid } from '../lib/util';

export const feedRoutes = new Hono<AppEnv>();

// 同じ教室の仲間IDセットを取得
async function getSameClassMemberIds(db: D1Database, userId: string, since: string): Promise<Set<string>> {
  const rows = await db
    .prepare(
      `SELECT DISTINCT ep2.member_id
       FROM event_participants ep1
       JOIN event_participants ep2 ON ep2.event_id = ep1.event_id
       JOIN events e ON e.id = ep1.event_id
       WHERE ep1.member_id = ?
         AND ep1.status IN ('attended', 'reserved')
         AND ep2.status IN ('attended', 'reserved')
         AND e.start_at >= ?`,
    )
    .bind(userId, since)
    .all<{ member_id: string }>();
  const set = new Set<string>();
  for (const r of rows.results) {
    set.add(r.member_id);
  }
  return set;
}

function displayNickname(nickname: string | null | undefined, fullName: string | null | undefined): string {
  const nick = nickname?.trim();
  if (nick) return nick;
  const name = fullName?.trim() ?? '';
  if (!name) return '仲間';
  const parts = name.split(/[\s　]+/).filter(Boolean);
  return parts[0] ?? name;
}

feedRoutes.get('/feed', requireMember, async (c) => {
  const user = c.get('user');
  const scope = c.req.query('scope') === 'same' ? 'same' : 'all';
  const since = new Date(Date.now() - 90 * 86400_000).toISOString();
  const sameClassIds = await getSameClassMemberIds(c.env.DB, user.id, since);

  const rows =
    scope === 'same'
      ? await c.env.DB.prepare(
          `SELECT DISTINCT fp.id, fp.member_id, u.nickname, u.name, fp.message, fp.streak_days, fp.created_at
           FROM feed_posts fp
           JOIN users u ON u.id = fp.member_id
           WHERE fp.created_at >= ?
             AND (
               fp.member_id = ?
               OR fp.member_id IN (
                 SELECT ep2.member_id
                 FROM event_participants ep1
                 JOIN event_participants ep2 ON ep2.event_id = ep1.event_id
                 JOIN events e ON e.id = ep1.event_id
                 WHERE ep1.member_id = ?
                   AND ep1.status IN ('attended', 'reserved')
                   AND ep2.status IN ('attended', 'reserved')
                   AND e.start_at >= ?
               )
             )
           ORDER BY fp.created_at DESC
           LIMIT 40`,
        )
          .bind(since, user.id, user.id, since)
          .all<{ id: string; member_id: string; nickname: string | null; name: string; message: string; streak_days: number; created_at: string }>()
      : await c.env.DB.prepare(
          `SELECT fp.id, fp.member_id, u.nickname, u.name, fp.message, fp.streak_days, fp.created_at
           FROM feed_posts fp
           JOIN users u ON u.id = fp.member_id
           WHERE fp.created_at >= ?
           ORDER BY fp.created_at DESC
           LIMIT 40`,
        )
          .bind(since)
          .all<{ id: string; member_id: string; nickname: string | null; name: string; message: string; streak_days: number; created_at: string }>();

  const postIds = rows.results.map((r) => r.id);
  const cheerRows =
    postIds.length > 0
      ? await c.env.DB.prepare(
          `SELECT ch.post_id, ch.from_member_id, ch.stamp, u.nickname as from_nickname, u.name as from_name
           FROM cheers ch
           JOIN users u ON u.id = ch.from_member_id
           WHERE ch.post_id IN (${postIds.map(() => '?').join(',')})
           ORDER BY ch.created_at DESC`,
        )
          .bind(...postIds)
          .all<{ post_id: string; from_member_id: string; stamp: CheerStamp; from_nickname: string | null; from_name: string }>()
      : { results: [] };

  const commentRows =
    postIds.length > 0
      ? await c.env.DB.prepare(
          `SELECT fc.id, fc.post_id, fc.sender_id, u.nickname as sender_nickname, u.name as sender_name, fc.message, fc.created_at
           FROM feed_comments fc
           JOIN users u ON u.id = fc.sender_id
           WHERE fc.post_id IN (${postIds.map(() => '?').join(',')})
           ORDER BY fc.created_at ASC`,
        )
          .bind(...postIds)
          .all<{
            id: string;
            post_id: string;
            sender_id: string;
            sender_nickname: string | null;
            sender_name: string;
            message: string;
            created_at: string;
          }>()
          .catch(() => ({ results: [] }))
      : { results: [] };

  const posts: FeedPost[] = rows.results.map((r) => {
    const cheers: Record<CheerStamp, number> = { clap: 0, muscle: 0, flower: 0, fire: 0 };
    const myCheers: CheerStamp[] = [];
    const cheerUsers: string[] = [];
    let totalCheers = 0;
    for (const ch of cheerRows.results) {
      if (ch.post_id !== r.id) continue;
      cheers[ch.stamp] = (cheers[ch.stamp] ?? 0) + 1;
      totalCheers += 1;
      const cheerNick = displayNickname(ch.from_nickname, ch.from_name);
      if (!cheerUsers.includes(cheerNick)) {
        cheerUsers.push(cheerNick);
      }
      if (ch.from_member_id === user.id && !myCheers.includes(ch.stamp)) {
        myCheers.push(ch.stamp);
      }
    }
    const comments: FeedComment[] = commentRows.results
      .filter((fc) => fc.post_id === r.id)
      .map((fc) => ({
        id: fc.id,
        postId: fc.post_id,
        senderId: fc.sender_id,
        senderNickname: displayNickname(fc.sender_nickname, fc.sender_name),
        message: fc.message,
        createdAt: fc.created_at,
        isMine: fc.sender_id === user.id,
      }));
    return {
      id: r.id,
      memberId: r.member_id,
      nickname: displayNickname(r.nickname, r.name),
      message: r.message,
      streakDays: r.streak_days,
      createdAt: r.created_at,
      isMine: r.member_id === user.id,
      isSameClass: r.member_id !== user.id && sameClassIds.has(r.member_id),
      cheers,
      myCheers,
      cheerUsers,
      totalCheers,
      comments,
    };
  });

  // 自分宛ての応援・メッセージを既読にする
  const seenNow = nowIso();
  await c.env.DB.prepare(
    `UPDATE cheers SET seen_at = ?
     WHERE seen_at IS NULL AND post_id IN (SELECT id FROM feed_posts WHERE member_id = ?)`,
  )
    .bind(seenNow, user.id)
    .run();
  await c.env.DB.prepare(
    `UPDATE feed_comments SET seen_at = ?
     WHERE seen_at IS NULL AND post_id IN (SELECT id FROM feed_posts WHERE member_id = ?)`,
  )
    .bind(seenNow, user.id)
    .run()
    .catch(() => undefined);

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

feedRoutes.post('/feed/:postId/comments', requireMember, async (c) => {
  const user = c.get('user');
  const postId = c.req.param('postId');
  const post = await c.env.DB.prepare('SELECT id, member_id FROM feed_posts WHERE id = ?')
    .bind(postId)
    .first<{ id: string; member_id: string }>();
  if (!post) fail(404, 'not_found', '投稿が見つかりません');

  const body = await parseBody(c, feedCommentInputSchema);
  const id = uid();
  const createdAt = nowIso();
  // 自分の投稿への返信は最初から既読扱い
  const seenAt = post.member_id === user.id ? createdAt : null;

  await c.env.DB.prepare(
    'INSERT INTO feed_comments (id, post_id, sender_id, message, seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(id, postId, user.id, body.message, seenAt, createdAt)
    .run();

  const sender = await c.env.DB.prepare('SELECT nickname, name FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ nickname: string | null; name: string }>();

  const comment: FeedComment = {
    id,
    postId,
    senderId: user.id,
    senderNickname: displayNickname(sender?.nickname, sender?.name),
    message: body.message,
    createdAt,
    isMine: true,
  };
  return c.json({ data: comment }, 201);
});

feedRoutes.delete('/feed/:postId/comments/:commentId', requireMember, async (c) => {
  const user = c.get('user');
  const postId = c.req.param('postId');
  const commentId = c.req.param('commentId');
  const row = await c.env.DB.prepare('SELECT sender_id FROM feed_comments WHERE id = ? AND post_id = ?')
    .bind(commentId, postId)
    .first<{ sender_id: string }>();
  if (!row) fail(404, 'not_found', 'メッセージが見つかりません');
  if (row.sender_id !== user.id) fail(403, 'forbidden', '自分のメッセージのみ削除できます');
  await c.env.DB.prepare('DELETE FROM feed_comments WHERE id = ?').bind(commentId).run();
  return c.json({ data: { ok: true } });
});

// ---------- 体操グループチャット ----------

async function assertChatRoomAccess(db: D1Database, eventId: string, userId: string, role: Role): Promise<void> {
  const ev = await db
    .prepare('SELECT id, type, therapist_id FROM events WHERE id = ?')
    .bind(eventId)
    .first<{ id: string; type: string; therapist_id: string }>();
  if (!ev || ev.type !== 'group') {
    fail(404, 'not_found', '体操グループが見つかりません');
  }
  if (role === 'therapist') {
    if (ev.therapist_id !== userId) {
      fail(403, 'forbidden', 'このチャットルームにアクセスする権限がありません');
    }
    return;
  }
  const part = await db
    .prepare(
      `SELECT status FROM event_participants
       WHERE event_id = ? AND member_id = ? AND status IN ('reserved', 'attended')`,
    )
    .bind(eventId, userId)
    .first<{ status: string }>();
  if (!part) {
    fail(403, 'forbidden', 'この体操の会に参加・予約している方のみ利用できます');
  }
}

feedRoutes.get('/chat/rooms', requireAuth, async (c) => {
  const user = c.get('user');

  const events =
    user.role === 'therapist'
      ? await c.env.DB.prepare(
          `SELECT e.id, e.title, e.start_at, e.venue,
                  (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status IN ('reserved', 'attended')) as participant_count
           FROM events e
           WHERE e.type = 'group' AND e.therapist_id = ?
           ORDER BY e.start_at DESC
           LIMIT 20`,
        )
          .bind(user.id)
          .all<{ id: string; title: string; start_at: string; venue: string | null; participant_count: number }>()
      : await c.env.DB.prepare(
          `SELECT e.id, e.title, e.start_at, e.venue,
                  (SELECT COUNT(*) FROM event_participants ep2 WHERE ep2.event_id = e.id AND ep2.status IN ('reserved', 'attended')) as participant_count
           FROM events e
           JOIN event_participants ep ON ep.event_id = e.id
           WHERE e.type = 'group'
             AND ep.member_id = ?
             AND ep.status IN ('reserved', 'attended')
           ORDER BY e.start_at DESC
           LIMIT 20`,
        )
          .bind(user.id)
          .all<{ id: string; title: string; start_at: string; venue: string | null; participant_count: number }>();

  const rooms: ChatRoom[] = [];
  for (const ev of events.results) {
    const last = await c.env.DB.prepare(
      `SELECT m.message, m.created_at, u.nickname as sender_nickname, u.name as sender_name
       FROM event_chat_messages m
       JOIN users u ON u.id = m.sender_id
       WHERE m.event_id = ?
       ORDER BY m.created_at DESC
       LIMIT 1`,
    )
      .bind(ev.id)
      .first<{ message: string; created_at: string; sender_nickname: string | null; sender_name: string }>();

    rooms.push({
      eventId: ev.id,
      title: ev.title,
      startAt: ev.start_at,
      venue: ev.venue,
      participantCount: ev.participant_count,
      lastMessage: last
        ? {
            senderName: displayNickname(last.sender_nickname, last.sender_name),
            message: last.message,
            createdAt: last.created_at,
          }
        : null,
    });
  }

  return c.json({ data: rooms });
});

feedRoutes.get('/chat/rooms/:eventId/messages', requireAuth, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('eventId');
  await assertChatRoomAccess(c.env.DB, eventId, user.id, user.role);

  const rows = await c.env.DB.prepare(
    `SELECT m.id, m.event_id, m.sender_id, u.nickname as sender_nickname, u.name as sender_name, u.role as sender_role, m.message, m.created_at
     FROM event_chat_messages m
     JOIN users u ON u.id = m.sender_id
     WHERE m.event_id = ?
     ORDER BY m.created_at ASC
     LIMIT 100`,
  )
    .bind(eventId)
    .all<{
      id: string;
      event_id: string;
      sender_id: string;
      sender_nickname: string | null;
      sender_name: string;
      sender_role: Role;
      message: string;
      created_at: string;
    }>();

  const messages: ChatMessage[] = rows.results.map((r) => ({
    id: r.id,
    eventId: r.event_id,
    senderId: r.sender_id,
    senderName: displayNickname(r.sender_nickname, r.sender_name),
    senderRole: r.sender_role,
    message: r.message,
    createdAt: r.created_at,
    isMine: r.sender_id === user.id,
  }));

  return c.json({ data: messages });
});

feedRoutes.post('/chat/rooms/:eventId/messages', requireAuth, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('eventId');
  await assertChatRoomAccess(c.env.DB, eventId, user.id, user.role);

  const body = await parseBody(c, chatMessageInputSchema);
  const id = uid();
  const createdAt = nowIso();
  await c.env.DB.prepare(
    'INSERT INTO event_chat_messages (id, event_id, sender_id, message, created_at) VALUES (?, ?, ?, ?, ?)',
  )
    .bind(id, eventId, user.id, body.message, createdAt)
    .run();

  const sender = await c.env.DB.prepare('SELECT nickname, name, role FROM users WHERE id = ?')
    .bind(user.id)
    .first<{ nickname: string | null; name: string; role: Role }>();

  const created: ChatMessage = {
    id,
    eventId,
    senderId: user.id,
    senderName: displayNickname(sender?.nickname, sender?.name),
    senderRole: sender?.role ?? user.role,
    message: body.message,
    createdAt,
    isMine: true,
  };
  return c.json({ data: created }, 201);
});

feedRoutes.delete('/chat/rooms/:eventId/messages/:messageId', requireAuth, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('eventId');
  const messageId = c.req.param('messageId');
  await assertChatRoomAccess(c.env.DB, eventId, user.id, user.role);

  const msg = await c.env.DB.prepare('SELECT id, sender_id FROM event_chat_messages WHERE id = ? AND event_id = ?')
    .bind(messageId, eventId)
    .first<{ id: string; sender_id: string }>();
  if (!msg) fail(404, 'not_found', 'メッセージが見つかりません');
  if (msg.sender_id !== user.id && user.role !== 'therapist') {
    fail(403, 'forbidden', '自分のメッセージのみ削除できます');
  }

  await c.env.DB.prepare('DELETE FROM event_chat_messages WHERE id = ?').bind(messageId).run();
  return c.json({ data: { ok: true } });
});
