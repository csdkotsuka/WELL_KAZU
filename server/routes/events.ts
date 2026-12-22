import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { calculatePersonalFee, computeEventStatus, RISK_TAG_CODES, RISK_TAGS, type RiskTagCode } from '../../shared/constants';
import { addParticipantSchema, eventInputSchema, participantUpdateSchema, reviewMenuSchema } from '../../shared/schemas';
import type { BroadcastPreviewItem, EventDetail, EventSummary, Participant, ParticipantStatus, RiskGroup } from '../../shared/types';
import { requireAuth, requireMember, requireTherapist } from '../lib/auth';
import { loadPrescriptionDetail, mapExercise, type ExerciseRow } from '../lib/prescriptionHelper';
import { ageFrom, fail, jstDate, nowIso, parseBody, parseJson, randomToken, uid } from '../lib/util';
import {
  deleteGoogleCalendarEvent,
  isGoogleCalendarConfigured,
  syncBidirectionalGoogleCalendar,
  upsertGoogleCalendarEvent,
} from '../services/gcal';
import { sendEventReservationNotice } from '../services/notify';
import { ensureReceiptsSchema, loadAppSettings } from './receipts';

export const eventRoutes = new Hono<AppEnv>();

const riskTagArray = z.array(z.enum(RISK_TAG_CODES));

const flyerUploadSchema = z.object({
  mime: z.enum(['image/jpeg', 'image/png', 'image/webp']),
  dataBase64: z.string().min(1).max(2_200_000),
});

interface EventRow {
  id: string;
  type: 'group' | 'personal';
  title: string;
  description: string | null;
  venue: string | null;
  venue_address: string | null;
  start_at: string;
  end_at: string;
  capacity: number;
  fee?: number | null;
  status: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
  checkin_token: string;
  review_prescription_id: string | null;
  reserved_count: number;
  attended_count: number;
  my_status: ParticipantStatus | null;
  primary_member_id: string | null;
  primary_member_name: string | null;
  has_flyer: number;
}

function mapEventSummary(r: EventRow): EventSummary {
  return {
    id: r.id,
    type: r.type,
    title: r.title,
    description: r.description,
    venue: r.venue,
    venueAddress: r.venue_address ?? null,
    startAt: r.start_at,
    endAt: r.end_at,
    capacity: r.capacity,
    fee: typeof r.fee === 'number' && Number.isFinite(r.fee) ? r.fee : 0,
    status: computeEventStatus(r.status, r.start_at, r.end_at),
    reservedCount: r.reserved_count,
    attendedCount: r.attended_count,
    myStatus: r.my_status,
    primaryMemberId: r.primary_member_id,
    primaryMemberName: r.primary_member_name,
    hasFlyer: Boolean(r.has_flyer),
  };
}

eventRoutes.get('/events', requireAuth, async (c) => {
  const user = c.get('user');
  const typeFilter = c.req.query('type');
  const where: string[] = [];
  const binds: unknown[] = [user.id];

  if (user.role === 'member') {
    // 一般顧客には集団体操と「自分が対象者のパーソナル」のみ表示する
    where.push(
      "e.status != 'cancelled' AND (e.type = 'group' OR (e.type = 'personal' AND EXISTS (SELECT 1 FROM event_participants ep2 WHERE ep2.event_id = e.id AND ep2.member_id = ? AND ep2.status != 'cancelled')))",
    );
    binds.push(user.id);
  }
  if (typeFilter === 'group' || typeFilter === 'personal') {
    where.push('e.type = ?');
    binds.push(typeFilter);
  }
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  const rows = await c.env.DB.prepare(
    `SELECT e.*,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status IN ('reserved','attended')) as reserved_count,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status = 'attended') as attended_count,
      (SELECT ep.status FROM event_participants ep WHERE ep.event_id = e.id AND ep.member_id = ?) as my_status,
      (SELECT ep.member_id FROM event_participants ep WHERE ep.event_id = e.id AND ep.status != 'cancelled' ORDER BY ep.reserved_at ASC LIMIT 1) as primary_member_id,
      (SELECT u.name FROM event_participants ep JOIN users u ON u.id = ep.member_id WHERE ep.event_id = e.id AND ep.status != 'cancelled' ORDER BY ep.reserved_at ASC LIMIT 1) as primary_member_name,
      EXISTS(SELECT 1 FROM event_flyers ef WHERE ef.event_id = e.id) as has_flyer
     FROM events e
     ${whereSql}
     ORDER BY e.start_at DESC`,
  )
    .bind(...binds)
    .all<EventRow>();

  return c.json({ data: rows.results.map(mapEventSummary) });
});

eventRoutes.get('/events/venues', requireTherapist, async (c) => {
  const rows = await c.env.DB.prepare(
    `SELECT venue, MAX(start_at) as last_used
     FROM events
     WHERE venue IS NOT NULL AND TRIM(venue) != ''
     GROUP BY TRIM(venue)
     ORDER BY last_used DESC`,
  ).all<{ venue: string; last_used: string }>();
  return c.json({ data: rows.results.map((r) => r.venue.trim()) });
});

eventRoutes.post('/events', requireTherapist, async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, eventInputSchema);
  const id = uid();
  const token = randomToken(16);
  const now = nowIso();
  const computedStatus = computeEventStatus(body.status ?? 'scheduled', body.startAt, body.endAt);

  await ensureReceiptsSchema(c.env.DB);

  let fee = body.fee ?? 0;
  if (body.type === 'personal' && body.fee === undefined) {
    const settings = await loadAppSettings(c.env.DB);
    fee = calculatePersonalFee(body.startAt, body.endAt, settings.personalHourlyRate);
  }

  let googleEventId: string | null = null;
  if (body.type === 'group') {
    try {
      googleEventId = await upsertGoogleCalendarEvent(c.env, {
        title: body.title,
        description: body.description ?? null,
        venue: body.venue ?? null,
        startAt: body.startAt,
        endAt: body.endAt,
        googleEventId: null,
      });
    } catch {
      // カレンダー同期失敗時もイベント登録は継続する
    }
  }

  try {
    await c.env.DB.prepare(
      `INSERT INTO events (id, therapist_id, type, title, description, venue, venue_address, start_at, end_at, capacity, fee, status, checkin_token, google_event_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        user.id,
        body.type,
        body.title,
        body.description ?? null,
        body.venue ?? null,
        body.venueAddress ?? null,
        body.startAt,
        body.endAt,
        body.type === 'personal' ? 1 : body.capacity,
        fee,
        computedStatus,
        token,
        googleEventId,
        now,
        now,
      )
      .run();
  } catch {
    // 0014 未適用時のフォールバック
    await c.env.DB.prepare(
      `INSERT INTO events (id, therapist_id, type, title, description, venue, venue_address, start_at, end_at, capacity, status, checkin_token, google_event_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    )
      .bind(
        id,
        user.id,
        body.type,
        body.title,
        body.description ?? null,
        body.venue ?? null,
        body.venueAddress ?? null,
        body.startAt,
        body.endAt,
        body.type === 'personal' ? 1 : body.capacity,
        computedStatus,
        token,
        googleEventId,
        now,
        now,
      )
      .run();
  }

  if (body.type === 'personal' && body.memberId) {
    await c.env.DB.prepare(
      `INSERT INTO event_participants (event_id, member_id, status, reserved_at)
       VALUES (?, ?, 'reserved', ?)
       ON CONFLICT(event_id, member_id) DO UPDATE SET status = 'reserved', reserved_at = excluded.reserved_at`,
    )
      .bind(id, body.memberId, now)
      .run();
  }

  return c.json({ data: { id, googleEventId, fee } }, 201);
});

eventRoutes.post('/events/sync-calendar', requireAuth, async (c) => {
  if (!isGoogleCalendarConfigured(c.env)) {
    return c.json({ data: { pulled: 0, pushed: 0, configured: false } });
  }
  const result = await syncBidirectionalGoogleCalendar(
    c.env,
    c.env.DB,
    () => uid(),
    () => randomToken(16),
  );
  return c.json({ data: { ...result, configured: true } });
});

eventRoutes.get('/events/:id/flyer', async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT mime, data_base64 FROM event_flyers WHERE event_id = ?')
    .bind(id)
    .first<{ mime: string; data_base64: string }>();
  if (!row) fail(404, 'not_found', 'フライヤーが見つかりません');

  const bin = atob(row.data_base64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return new Response(bytes, {
    headers: {
      'Content-Type': row.mime,
      'Cache-Control': 'no-cache',
    },
  });
});

eventRoutes.put('/events/:id/flyer', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const body = await parseBody(c, flyerUploadSchema);
  const exists = await c.env.DB.prepare('SELECT id FROM events WHERE id = ?').bind(id).first<{ id: string }>();
  if (!exists) fail(404, 'not_found', 'イベントが見つかりません');

  const approxSize = Math.floor((body.dataBase64.length * 3) / 4);
  if (approxSize > 1_600_000) fail(400, 'too_large', '画像サイズが大きすぎます（1.5MB以下にしてください）');

  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO event_flyers (event_id, mime, data_base64, size, updated_at)
     VALUES (?, ?, ?, ?, ?)
     ON CONFLICT(event_id) DO UPDATE SET mime = excluded.mime, data_base64 = excluded.data_base64, size = excluded.size, updated_at = excluded.updated_at`,
  )
    .bind(id, body.mime, body.dataBase64, approxSize, now)
    .run();
  return c.json({ data: { hasFlyer: true, updatedAt: now } });
});

eventRoutes.delete('/events/:id/flyer', requireTherapist, async (c) => {
  const id = c.req.param('id');
  await c.env.DB.prepare('DELETE FROM event_flyers WHERE event_id = ?').bind(id).run();
  return c.json({ data: { hasFlyer: false } });
});

eventRoutes.get('/events/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const id = c.req.param('id');
  const row = await c.env.DB.prepare(
    `SELECT e.*,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status IN ('reserved','attended')) as reserved_count,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = e.id AND ep.status = 'attended') as attended_count,
      (SELECT ep.status FROM event_participants ep WHERE ep.event_id = e.id AND ep.member_id = ?) as my_status,
      (SELECT ep.member_id FROM event_participants ep WHERE ep.event_id = e.id AND ep.status != 'cancelled' ORDER BY ep.reserved_at ASC LIMIT 1) as primary_member_id,
      (SELECT u.name FROM event_participants ep JOIN users u ON u.id = ep.member_id WHERE ep.event_id = e.id AND ep.status != 'cancelled' ORDER BY ep.reserved_at ASC LIMIT 1) as primary_member_name,
      EXISTS(SELECT 1 FROM event_flyers ef WHERE ef.event_id = e.id) as has_flyer
     FROM events e WHERE e.id = ?`,
  )
    .bind(user.id, id)
    .first<EventRow>();

  if (!row) fail(404, 'not_found', 'イベントが見つかりません');
  if (user.role === 'member' && row.type === 'personal' && (!row.my_status || row.my_status === 'cancelled')) {
    fail(403, 'forbidden', 'この予定は閲覧できません');
  }

  const reviewPrescription = row.review_prescription_id
    ? await loadPrescriptionDetail(c.env.DB, row.review_prescription_id)
    : null;

  const detail: EventDetail = {
    ...mapEventSummary(row),
    checkinToken: user.role === 'therapist' ? row.checkin_token : null,
    reviewPrescription,
  };
  return c.json({ data: detail });
});

eventRoutes.patch('/events/:id', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const body = await parseBody(c, eventInputSchema.partial());
  const sets: string[] = [];
  const vals: unknown[] = [];
  const map: Array<[keyof typeof body, string]> = [
    ['type', 'type'],
    ['title', 'title'],
    ['description', 'description'],
    ['venue', 'venue'],
    ['venueAddress', 'venue_address'],
    ['startAt', 'start_at'],
    ['endAt', 'end_at'],
    ['capacity', 'capacity'],
    ['fee', 'fee'],
    ['status', 'status'],
  ];
  for (const [k, col] of map) {
    if (body[k] !== undefined) {
      sets.push(`${col} = ?`);
      vals.push(body[k]);
    }
  }
  if (sets.length) {
    sets.push('updated_at = ?');
    vals.push(nowIso(), id);
    await ensureReceiptsSchema(c.env.DB);
    try {
      await c.env.DB.prepare(`UPDATE events SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run();
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (msg.includes('no such column') && msg.includes('fee')) {
        await ensureReceiptsSchema(c.env.DB, true);
        await c.env.DB.prepare(`UPDATE events SET ${sets.join(', ')} WHERE id = ?`).bind(...vals).run();
      } else {
        throw err;
      }
    }
  }

  const updated = await c.env.DB.prepare(
    'SELECT type, title, description, venue, start_at, end_at, status, google_event_id FROM events WHERE id = ?',
  )
    .bind(id)
    .first<{
      type: string;
      title: string;
      description: string | null;
      venue: string | null;
      start_at: string;
      end_at: string;
      status: string;
      google_event_id: string | null;
    }>();

  if (updated && updated.type === 'group') {
    try {
      if (updated.status === 'cancelled') {
        await deleteGoogleCalendarEvent(c.env, updated.google_event_id);
      } else {
        const gid = await upsertGoogleCalendarEvent(c.env, {
          title: updated.title,
          description: updated.description,
          venue: updated.venue,
          startAt: updated.start_at,
          endAt: updated.end_at,
          googleEventId: updated.google_event_id,
        });
        if (gid && gid !== updated.google_event_id) {
          await c.env.DB.prepare('UPDATE events SET google_event_id = ? WHERE id = ?').bind(gid, id).run();
        }
      }
    } catch {
      // カレンダー同期失敗時もDB更新は維持
    }
  }

  return c.json({ data: { id } });
});

eventRoutes.delete('/events/:id', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const existing = await c.env.DB.prepare('SELECT google_event_id FROM events WHERE id = ?')
    .bind(id)
    .first<{ google_event_id: string | null }>();
  await c.env.DB.prepare("UPDATE events SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(nowIso(), id).run();
  if (existing?.google_event_id) {
    try {
      await deleteGoogleCalendarEvent(c.env, existing.google_event_id);
    } catch {
      // ignore
    }
  }
  return c.json({ data: { ok: true } });
});

async function loadParticipants(db: D1Database, eventId: string): Promise<Participant[]> {
  const rows = await db
    .prepare(
      `SELECT ep.member_id, u.name, u.nickname, u.member_code, u.birth_date,
              ep.status, ep.checked_in_at, ep.checkin_method
       FROM event_participants ep
       JOIN users u ON u.id = ep.member_id
       WHERE ep.event_id = ?
       ORDER BY CASE ep.status WHEN 'attended' THEN 0 WHEN 'reserved' THEN 1 WHEN 'waitlisted' THEN 2 ELSE 3 END, ep.reserved_at ASC`,
    )
    .bind(eventId)
    .all<{
      member_id: string;
      name: string;
      nickname: string | null;
      member_code: string | null;
      birth_date: string | null;
      status: ParticipantStatus;
      checked_in_at: string | null;
      checkin_method: 'qr' | 'manual' | null;
    }>();

  const tagRows = await db
    .prepare(
      `SELECT mrt.member_id, mrt.tag_code
       FROM member_risk_tags mrt
       JOIN event_participants ep ON ep.member_id = mrt.member_id
       WHERE ep.event_id = ? AND mrt.status = 'approved'`,
    )
    .bind(eventId)
    .all<{ member_id: string; tag_code: RiskTagCode }>();

  const tagMap = new Map<string, RiskTagCode[]>();
  for (const t of tagRows.results) {
    const arr = tagMap.get(t.member_id) ?? [];
    if (!arr.includes(t.tag_code)) arr.push(t.tag_code);
    tagMap.set(t.member_id, arr);
  }

  const rxRows = await db
    .prepare(
      `SELECT p.member_id, p.id, p.title
       FROM prescriptions p
       JOIN event_participants ep ON ep.member_id = p.member_id
       WHERE ep.event_id = ? AND p.status = 'active'
       ORDER BY p.created_at DESC`,
    )
    .bind(eventId)
    .all<{ member_id: string; id: string; title: string }>();
  const rxMap = new Map<string, { id: string; title: string }>();
  for (const rx of rxRows.results) {
    if (!rxMap.has(rx.member_id)) {
      rxMap.set(rx.member_id, { id: rx.id, title: rx.title });
    }
  }

  const sinceDate = jstDate(new Date(Date.now() - 6 * 86400_000));
  const logRows = await db
    .prepare(
      `SELECT el.member_id, el.log_date, el.pain_nrs
       FROM exercise_logs el
       JOIN event_participants ep ON ep.member_id = el.member_id
       WHERE ep.event_id = ? AND el.is_completed = 1 AND el.log_date >= ?
       ORDER BY el.log_date DESC`,
    )
    .bind(eventId, sinceDate)
    .all<{ member_id: string; log_date: string; pain_nrs: number | null }>();

  const logMap = new Map<string, { dates: Set<string>; lastDate: string | null; latestPain: number | null }>();
  for (const l of logRows.results) {
    const cur = logMap.get(l.member_id) ?? { dates: new Set<string>(), lastDate: null, latestPain: null };
    cur.dates.add(l.log_date);
    if (!cur.lastDate) {
      cur.lastDate = l.log_date;
      cur.latestPain = l.pain_nrs;
    }
    logMap.set(l.member_id, cur);
  }

  return rows.results.map((r) => {
    const rx = rxMap.get(r.member_id);
    const lg = logMap.get(r.member_id);
    return {
      memberId: r.member_id,
      name: r.name,
      nickname: r.nickname,
      memberCode: r.member_code,
      age: ageFrom(r.birth_date),
      status: r.status,
      checkedInAt: r.checked_in_at,
      checkinMethod: r.checkin_method,
      tags: tagMap.get(r.member_id) ?? [],
      activePrescriptionId: rx?.id ?? null,
      activePrescriptionTitle: rx?.title ?? null,
      checklistDoneDays7: lg?.dates.size ?? 0,
      checklistLastDate: lg?.lastDate ?? null,
      checklistLatestPain: lg?.latestPain ?? null,
    };
  });
}

eventRoutes.get('/events/:id/participants', requireTherapist, async (c) => {
  const list = await loadParticipants(c.env.DB, c.req.param('id'));
  return c.json({ data: list });
});

eventRoutes.post('/events/:id/participants', requireTherapist, async (c) => {
  const eventId = c.req.param('id');
  const body = await parseBody(c, addParticipantSchema);
  const now = nowIso();
  const status: ParticipantStatus = body.attended ? 'attended' : 'reserved';
  await c.env.DB.prepare(
    `INSERT INTO event_participants (event_id, member_id, status, reserved_at, checked_in_at, checkin_method)
     VALUES (?, ?, ?, ?, ?, ?)
     ON CONFLICT(event_id, member_id) DO UPDATE SET status = excluded.status, checked_in_at = excluded.checked_in_at, checkin_method = excluded.checkin_method`,
  )
    .bind(eventId, body.memberId, status, now, body.attended ? now : null, body.attended ? 'manual' : null)
    .run();
  return c.json({ data: { ok: true } });
});

async function promoteWaitlist(db: D1Database, eventId: string): Promise<void> {
  const next = await db
    .prepare("SELECT member_id FROM event_participants WHERE event_id = ? AND status = 'waitlisted' ORDER BY reserved_at ASC LIMIT 1")
    .bind(eventId)
    .first<{ member_id: string }>();
  if (next) {
    await db
      .prepare("UPDATE event_participants SET status = 'reserved' WHERE event_id = ? AND member_id = ?")
      .bind(eventId, next.member_id)
      .run();
  }
}

eventRoutes.patch('/events/:id/participants/:memberId', requireTherapist, async (c) => {
  const eventId = c.req.param('id');
  const memberId = c.req.param('memberId');
  const body = await parseBody(c, participantUpdateSchema);
  const now = nowIso();
  await c.env.DB.prepare(
    `UPDATE event_participants
     SET status = ?,
         checked_in_at = CASE WHEN ? = 'attended' THEN COALESCE(checked_in_at, ?) ELSE checked_in_at END,
         checkin_method = CASE WHEN ? = 'attended' THEN COALESCE(checkin_method, 'manual') ELSE checkin_method END
     WHERE event_id = ? AND member_id = ?`,
  )
    .bind(body.status, body.status, now, body.status, eventId, memberId)
    .run();

  if (body.status === 'cancelled') await promoteWaitlist(c.env.DB, eventId);
  return c.json({ data: { ok: true } });
});

eventRoutes.post('/events/:id/reserve', requireMember, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('id');
  const ev = await c.env.DB.prepare(
    `SELECT type, title, start_at, venue, capacity, status, end_at,
      (SELECT COUNT(*) FROM event_participants ep WHERE ep.event_id = events.id AND ep.status IN ('reserved','attended')) as cnt
     FROM events WHERE id = ?`,
  )
    .bind(eventId)
    .first<{
      type: 'group' | 'personal';
      title: string;
      start_at: string;
      venue: string | null;
      capacity: number;
      status: string;
      end_at: string;
      cnt: number;
    }>();
  if (!ev || ev.status === 'cancelled') fail(404, 'not_found', 'イベントが見つかりません');
  if (ev.type !== 'group') {
    fail(403, 'forbidden', 'パーソナルトレーニングは管理者から登録されます');
  }
  if (ev.status === 'completed' || ev.end_at < nowIso()) {
    fail(400, 'event_ended', '終了したイベントは予約できません');
  }

  const status: ParticipantStatus = ev.cnt >= ev.capacity ? 'waitlisted' : 'reserved';
  await c.env.DB.prepare(
    `INSERT INTO event_participants (event_id, member_id, status, reserved_at)
     VALUES (?, ?, ?, ?)
     ON CONFLICT(event_id, member_id) DO UPDATE SET status = excluded.status, reserved_at = excluded.reserved_at`,
  )
    .bind(eventId, user.id, status, nowIso())
    .run();

  try {
    await sendEventReservationNotice(c.env, {
      memberId: user.id,
      eventTitle: ev.title,
      startAt: ev.start_at,
      venue: ev.venue,
      status: status === 'waitlisted' ? 'waitlisted' : 'reserved',
    });
  } catch {
    // 通知失敗時も予約自体は成功扱いとする
  }

  return c.json({ data: { status } });
});

eventRoutes.delete('/events/:id/reserve', requireMember, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('id');
  await c.env.DB.prepare("UPDATE event_participants SET status = 'cancelled' WHERE event_id = ? AND member_id = ?")
    .bind(eventId, user.id)
    .run();
  await promoteWaitlist(c.env.DB, eventId);
  return c.json({ data: { ok: true } });
});

eventRoutes.post('/events/:id/checkin-qr', requireTherapist, async (c) => {
  const eventId = c.req.param('id');
  const token = randomToken(16);
  await c.env.DB.prepare('UPDATE events SET checkin_token = ?, updated_at = ? WHERE id = ?').bind(token, nowIso(), eventId).run();
  return c.json({ data: { checkinToken: token } });
});

eventRoutes.post('/checkin/:token', requireMember, async (c) => {
  const user = c.get('user');
  const token = c.req.param('token');
  const ev = await c.env.DB.prepare("SELECT id, title FROM events WHERE checkin_token = ? AND status != 'cancelled'")
    .bind(token)
    .first<{ id: string; title: string }>();
  if (!ev) fail(404, 'not_found', 'チェックインQRが無効です');

  const now = nowIso();
  await c.env.DB.prepare(
    `INSERT INTO event_participants (event_id, member_id, status, reserved_at, checked_in_at, checkin_method)
     VALUES (?, ?, 'attended', ?, ?, 'qr')
     ON CONFLICT(event_id, member_id) DO UPDATE SET status = 'attended', checked_in_at = COALESCE(checked_in_at, ?), checkin_method = 'qr'`,
  )
    .bind(ev.id, user.id, now, now, now)
    .run();

  return c.json({ data: { eventId: ev.id, title: ev.title, checkedInAt: now } });
});

// リスク・症状別グルーピング＋復習メニューとの禁忌衝突チェック
eventRoutes.get('/events/:id/risk-groups', requireTherapist, async (c) => {
  const eventId = c.req.param('id');
  const participants = (await loadParticipants(c.env.DB, eventId)).filter((p) => p.status !== 'cancelled');
  const ev = await c.env.DB.prepare('SELECT review_prescription_id FROM events WHERE id = ?')
    .bind(eventId)
    .first<{ review_prescription_id: string | null }>();
  const review = ev?.review_prescription_id ? await loadPrescriptionDetail(c.env.DB, ev.review_prescription_id) : null;

  // 代替種目名マップ
  const allEx = await c.env.DB.prepare('SELECT id, name FROM exercises').all<{ id: string; name: string }>();
  const exName = new Map(allEx.results.map((e) => [e.id, e.name]));

  const groups: RiskGroup[] = [];
  for (const tag of RISK_TAGS) {
    const members = participants
      .filter((p) => p.tags.includes(tag.code))
      .map((p) => ({ memberId: p.memberId, name: p.name, status: p.status }));
    if (members.length === 0) continue;

    const conflicts = (review?.items ?? [])
      .filter((it) => it.exercise.contraindicatedTags.includes(tag.code))
      .map((it) => ({
        exerciseId: it.exercise.id,
        exerciseName: it.exercise.name,
        alternativeName: it.exercise.alternativeExerciseId ? (exName.get(it.exercise.alternativeExerciseId) ?? null) : null,
      }));
    groups.push({ code: tag.code, members, conflicts });
  }

  const noneMembers = participants
    .filter((p) => p.tags.length === 0)
    .map((p) => ({ memberId: p.memberId, name: p.name, status: p.status }));
  if (noneMembers.length > 0) {
    groups.push({ code: 'none', members: noneMembers, conflicts: [] });
  }

  return c.json({ data: groups });
});

eventRoutes.put('/events/:id/review-menu', requireTherapist, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('id');
  const body = await parseBody(c, reviewMenuSchema);
  const pid = uid();
  const now = nowIso();

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "INSERT INTO prescriptions (id, member_id, therapist_id, event_id, title, source, status, created_at) VALUES (?, NULL, ?, ?, ?, 'template', 'active', ?)",
    ).bind(pid, user.id, eventId, body.title, now),
    ...body.items.map((it, idx) =>
      c.env.DB.prepare(
        'INSERT INTO prescription_items (id, prescription_id, exercise_id, reps, sets, hold_sec, frequency, note, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(uid(), pid, it.exerciseId, it.reps, it.sets, it.holdSec, it.frequency ?? '毎日', it.note, idx),
    ),
    c.env.DB.prepare('UPDATE events SET review_prescription_id = ?, updated_at = ? WHERE id = ?').bind(pid, now, eventId),
  ];
  await c.env.DB.batch(stmts);
  const detail = await loadPrescriptionDetail(c.env.DB, pid);
  return c.json({ data: detail });
});

async function buildBroadcastPlan(db: D1Database, eventId: string): Promise<{
  templateTitle: string;
  items: BroadcastPreviewItem[];
  resolved: {
    memberId: string;
    items: { exerciseId: string; reps: number | null; sets: number | null; holdSec: number | null; frequency: string | null; note: string | null }[];
  }[];
}> {
  const ev = await db
    .prepare('SELECT review_prescription_id FROM events WHERE id = ?')
    .bind(eventId)
    .first<{ review_prescription_id: string | null }>();
  if (!ev?.review_prescription_id) fail(400, 'no_review_menu', '先に「本日の復習メニュー」を設定してください');

  const tpl = await loadPrescriptionDetail(db, ev.review_prescription_id);
  if (!tpl) fail(404, 'not_found', '復習メニューが見つかりません');

  const exRows = await db.prepare('SELECT * FROM exercises').all<ExerciseRow>();
  const exMap = new Map(exRows.results.map((r) => [r.id, mapExercise(r)]));

  const attendees = (await loadParticipants(db, eventId)).filter((p) => p.status === 'attended');
  const preview: BroadcastPreviewItem[] = [];
  const resolved: {
    memberId: string;
    items: { exerciseId: string; reps: number | null; sets: number | null; holdSec: number | null; frequency: string | null; note: string | null }[];
  }[] = [];

  for (const p of attendees) {
    const tagSet = new Set(p.tags);
    const pItems: BroadcastPreviewItem['items'] = [];
    const rItems: (typeof resolved)[number]['items'] = [];
    const usedEx = new Set<string>();

    for (const item of tpl.items) {
      const hasConflict = item.exercise.contraindicatedTags.some((t) => tagSet.has(t));
      let chosen = item.exercise;
      let replacedFrom: string | null = null;
      if (hasConflict) {
        const alt = item.exercise.alternativeExerciseId ? exMap.get(item.exercise.alternativeExerciseId) : undefined;
        if (alt && !alt.contraindicatedTags.some((t) => tagSet.has(t))) {
          chosen = alt;
          replacedFrom = item.exercise.name;
        } else {
          continue; // 代替もなければ除外
        }
      }
      if (usedEx.has(chosen.id)) continue;
      usedEx.add(chosen.id);
      pItems.push({ exerciseId: chosen.id, exerciseName: chosen.name, replacedFrom });
      rItems.push({
        exerciseId: chosen.id,
        reps: item.reps ?? chosen.defaultReps,
        sets: item.sets ?? chosen.defaultSets,
        holdSec: item.holdSec ?? chosen.defaultHoldSec,
        frequency: item.frequency ?? '毎日',
        note: replacedFrom ? `${replacedFrom}の代替として安全調整` : item.note,
      });
    }
    preview.push({ memberId: p.memberId, name: p.name, items: pItems });
    resolved.push({ memberId: p.memberId, items: rItems });
  }
  // テンプレートの contraindicatedTags を検証済みのため未使用変数抑制
  void parseJson('[]', riskTagArray, []);
  return { templateTitle: tpl.title, items: preview, resolved };
}

eventRoutes.post('/events/:id/broadcast/preview', requireTherapist, async (c) => {
  const plan = await buildBroadcastPlan(c.env.DB, c.req.param('id'));
  return c.json({ data: { title: plan.templateTitle, members: plan.items } });
});

eventRoutes.post('/events/:id/broadcast', requireTherapist, async (c) => {
  const user = c.get('user');
  const eventId = c.req.param('id');
  const plan = await buildBroadcastPlan(c.env.DB, eventId);
  const now = nowIso();
  const today = jstDate();

  const stmts: D1PreparedStatement[] = [];
  for (const r of plan.resolved) {
    if (r.items.length === 0) continue;
    const pid = uid();
    stmts.push(
      c.env.DB.prepare(
        "UPDATE prescriptions SET status = 'archived' WHERE member_id = ? AND status = 'active' AND source = 'event_broadcast' AND event_id = ?",
      ).bind(r.memberId, eventId),
      c.env.DB.prepare(
        "INSERT INTO prescriptions (id, member_id, therapist_id, event_id, title, source, status, start_date, created_at) VALUES (?, ?, ?, ?, ?, 'event_broadcast', 'active', ?, ?)",
      ).bind(pid, r.memberId, user.id, eventId, plan.templateTitle, today, now),
    );
    r.items.forEach((it, idx) => {
      stmts.push(
        c.env.DB.prepare(
          'INSERT INTO prescription_items (id, prescription_id, exercise_id, reps, sets, hold_sec, frequency, note, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
        ).bind(uid(), pid, it.exerciseId, it.reps, it.sets, it.holdSec, it.frequency, it.note, idx),
      );
    });
  }
  if (stmts.length > 0) await c.env.DB.batch(stmts);
  return c.json({ data: { deliveredCount: plan.resolved.filter((r) => r.items.length > 0).length } });
});
