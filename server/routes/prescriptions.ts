import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { exerciseInputSchema, exerciseLogInputSchema, prescriptionInputSchema } from '../../shared/schemas';
import type { EventSummary, TodayChecklist } from '../../shared/types';
import { requireAuth, requireMember, requireTherapist } from '../lib/auth';
import { getApprovedRiskTags, loadPrescriptionDetail, mapExercise, type ExerciseRow } from '../lib/prescriptionHelper';
import { addDays, fail, jstDate, nowIso, parseBody, parseJson, uid } from '../lib/util';
import { suggestPrescription } from '../services/ai';

export const prescriptionRoutes = new Hono<AppEnv>();

const strArray = z.array(z.string());

prescriptionRoutes.get('/exercises', requireAuth, async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM exercises ORDER BY id ASC').all<ExerciseRow>();
  return c.json({ data: rows.results.map(mapExercise) });
});

prescriptionRoutes.post('/exercises', requireTherapist, async (c) => {
  const body = await parseBody(c, exerciseInputSchema);
  const id = uid();
  await c.env.DB.prepare(
    `INSERT INTO exercises (id, name, description, steps, cautions, video_url, posture, contraindicated_tags, alternative_exercise_id, default_reps, default_sets, default_hold_sec)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      body.name,
      body.description,
      JSON.stringify(body.steps),
      body.cautions,
      body.videoUrl,
      body.posture,
      JSON.stringify(body.contraindicatedTags),
      body.alternativeExerciseId,
      body.defaultReps,
      body.defaultSets,
      body.defaultHoldSec,
    )
    .run();
  return c.json({ data: { id } }, 201);
});

prescriptionRoutes.post('/members/:id/prescriptions/suggest', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const tags = await getApprovedRiskTags(c.env.DB, memberId);
  const tagSet = new Set(tags);

  const allEx = (await c.env.DB.prepare('SELECT * FROM exercises').all<ExerciseRow>()).results.map(mapExercise);
  const safe = allEx.filter((e) => !e.contraindicatedTags.some((t) => tagSet.has(t)));

  const intake = await c.env.DB.prepare('SELECT symptoms, pain_areas FROM intake_forms WHERE member_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(memberId)
    .first<{ symptoms: string | null; pain_areas: string }>();
  const karte = await c.env.DB.prepare('SELECT soap_a, soap_p FROM karte_records WHERE member_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(memberId)
    .first<{ soap_a: string; soap_p: string }>();

  const ctx = [
    `承認リスクタグ: ${tags.join(', ') || 'なし'}`,
    intake ? `症状:${intake.symptoms ?? ''} 痛み:${intake.pain_areas}` : '',
    karte ? `評価A:${karte.soap_a} 計画P:${karte.soap_p}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const { data, mode } = await suggestPrescription(c.env, memberId, ctx, safe);
  return c.json({ data: { ...data, mode } });
});

prescriptionRoutes.post('/members/:id/prescriptions', requireTherapist, async (c) => {
  const user = c.get('user');
  const memberId = c.req.param('id');
  const body = await parseBody(c, prescriptionInputSchema);
  const pid = uid();
  const now = nowIso();
  const today = jstDate();

  const stmts: D1PreparedStatement[] = [
    c.env.DB.prepare(
      "INSERT INTO prescriptions (id, member_id, therapist_id, title, note, source, status, start_date, created_at) VALUES (?, ?, ?, ?, ?, ?, 'active', ?, ?)",
    ).bind(pid, memberId, user.id, body.title, body.note ?? null, body.source, today, now),
    ...body.items.map((it, idx) =>
      c.env.DB.prepare(
        'INSERT INTO prescription_items (id, prescription_id, exercise_id, reps, sets, hold_sec, frequency, note, sort_order) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      ).bind(uid(), pid, it.exerciseId, it.reps, it.sets, it.holdSec, it.frequency ?? '毎日', it.note, idx),
    ),
  ];
  await c.env.DB.batch(stmts);
  const detail = await loadPrescriptionDetail(c.env.DB, pid);
  return c.json({ data: detail }, 201);
});

prescriptionRoutes.get('/prescriptions/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const detail = await loadPrescriptionDetail(c.env.DB, c.req.param('id'));
  if (!detail) fail(404, 'not_found', '処方が見つかりません');
  if (user.role === 'member' && detail.memberId !== user.id) {
    fail(403, 'forbidden', 'この処方を表示する権限がありません');
  }
  return c.json({ data: detail });
});

prescriptionRoutes.patch('/prescriptions/:id', requireTherapist, async (c) => {
  const status = c.req.query('status');
  if (status === 'archived' || status === 'active') {
    await c.env.DB.prepare('UPDATE prescriptions SET status = ? WHERE id = ?').bind(status, c.req.param('id')).run();
  }
  return c.json({ data: { ok: true } });
});

async function calcStreakDays(db: D1Database, memberId: string, today: string): Promise<number> {
  const rows = await db
    .prepare('SELECT DISTINCT log_date FROM exercise_logs WHERE member_id = ? AND is_completed = 1 ORDER BY log_date DESC LIMIT 60')
    .bind(memberId)
    .all<{ log_date: string }>();
  const set = new Set(rows.results.map((r) => r.log_date));
  let cur = set.has(today) ? today : addDays(today, -1);
  let streak = 0;
  while (set.has(cur)) {
    streak++;
    cur = addDays(cur, -1);
  }
  return streak;
}

prescriptionRoutes.get('/me/today', requireMember, async (c) => {
  const user = c.get('user');
  const today = jstDate();

  const rxRows = await c.env.DB.prepare(
    "SELECT id FROM prescriptions WHERE member_id = ? AND status = 'active' ORDER BY created_at DESC",
  )
    .bind(user.id)
    .all<{ id: string }>();

  const prescriptions: TodayChecklist['prescriptions'] = [];
  for (const r of rxRows.results) {
    const detail = await loadPrescriptionDetail(c.env.DB, r.id);
    if (!detail) continue;
    const log = await c.env.DB.prepare(
      'SELECT completed_item_ids, is_completed, pain_nrs FROM exercise_logs WHERE member_id = ? AND prescription_id = ? AND log_date = ?',
    )
      .bind(user.id, r.id, today)
      .first<{ completed_item_ids: string; is_completed: number; pain_nrs: number | null }>();

    prescriptions.push({
      prescription: detail,
      completedItemIds: log ? parseJson(log.completed_item_ids, strArray, []) : [],
      isCompleted: Boolean(log?.is_completed),
      painNrs: log?.pain_nrs ?? null,
    });
  }

  const streakDays = await calcStreakDays(c.env.DB, user.id, today);

  const unreadRow = await c.env.DB.prepare(
    `SELECT COUNT(*) as cnt
     FROM cheers ch JOIN feed_posts fp ON fp.id = ch.post_id
     WHERE fp.member_id = ? AND ch.seen_at IS NULL`,
  )
    .bind(user.id)
    .first<{ cnt: number }>();

  const nextEv = await c.env.DB.prepare(
    `SELECT e.*,
      (SELECT COUNT(*) FROM event_participants ep2 WHERE ep2.event_id = e.id AND ep2.status IN ('reserved','attended')) as reserved_count,
      (SELECT COUNT(*) FROM event_participants ep2 WHERE ep2.event_id = e.id AND ep2.status = 'attended') as attended_count,
      ep.status as my_status
     FROM event_participants ep JOIN events e ON e.id = ep.event_id
     WHERE ep.member_id = ? AND ep.status IN ('reserved','attended') AND e.status != 'cancelled' AND e.end_at >= ?
     ORDER BY e.start_at ASC LIMIT 1`,
  )
    .bind(user.id, nowIso())
    .first<{
      id: string;
      type: 'group' | 'personal';
      title: string;
      description: string | null;
      venue: string | null;
      start_at: string;
      end_at: string;
      capacity: number;
      fee?: number | null;
      status: 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
      reserved_count: number;
      attended_count: number;
      my_status: 'reserved' | 'attended';
    }>();

  const nextEvent: EventSummary | null = nextEv
    ? {
        id: nextEv.id,
        type: nextEv.type,
        title: nextEv.title,
        description: nextEv.description,
        venue: nextEv.venue,
        venueAddress: null,
        startAt: nextEv.start_at,
        endAt: nextEv.end_at,
        capacity: nextEv.capacity,
        fee: typeof nextEv.fee === 'number' && Number.isFinite(nextEv.fee) ? nextEv.fee : 0,
        status: nextEv.status,
        reservedCount: nextEv.reserved_count,
        attendedCount: nextEv.attended_count,
        myStatus: nextEv.my_status,
        primaryMemberId: null,
        primaryMemberName: null,
        hasFlyer: false,
      }
    : null;

  const data: TodayChecklist = {
    date: today,
    prescriptions,
    streakDays,
    unreadCheers: unreadRow?.cnt ?? 0,
    nextEvent,
  };
  return c.json({ data });
});

prescriptionRoutes.put('/me/logs/:prescriptionId/:date', requireMember, async (c) => {
  const user = c.get('user');
  const prescriptionId = c.req.param('prescriptionId');
  const date = c.req.param('date');
  const body = await parseBody(c, exerciseLogInputSchema);

  const detail = await loadPrescriptionDetail(c.env.DB, prescriptionId);
  if (!detail || detail.memberId !== user.id) fail(404, 'not_found', '処方が見つかりません');

  const validIds = new Set(detail.items.map((i) => i.id));
  const completedIds = body.completedItemIds.filter((id) => validIds.has(id));
  const isCompleted = detail.items.length > 0 && completedIds.length >= detail.items.length;

  const existing = await c.env.DB.prepare(
    'SELECT id FROM exercise_logs WHERE member_id = ? AND prescription_id = ? AND log_date = ?',
  )
    .bind(user.id, prescriptionId, date)
    .first<{ id: string }>();

  const logId = existing?.id ?? uid();
  const now = nowIso();

  if (existing) {
    await c.env.DB.prepare(
      'UPDATE exercise_logs SET completed_item_ids = ?, is_completed = ?, pain_nrs = ?, comment = ? WHERE id = ?',
    )
      .bind(JSON.stringify(completedIds), isCompleted ? 1 : 0, body.painNrs, body.comment, logId)
      .run();
  } else {
    await c.env.DB.prepare(
      'INSERT INTO exercise_logs (id, member_id, prescription_id, log_date, completed_item_ids, is_completed, pain_nrs, comment, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
    )
      .bind(logId, user.id, prescriptionId, date, JSON.stringify(completedIds), isCompleted ? 1 : 0, body.painNrs, body.comment, now)
      .run();
  }

  let streakDays = await calcStreakDays(c.env.DB, user.id, date);
  if (isCompleted) {
    const firstTitle = detail.items[0]?.exercise.name ?? detail.title;
    const msg =
      detail.items.length > 1
        ? `「${firstTitle}」ほか${detail.items.length}種目の自主トレを完了しました`
        : `「${firstTitle}」を完了しました`;

    await c.env.DB.prepare(
      `INSERT INTO feed_posts (id, member_id, exercise_log_id, message, streak_days, created_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(exercise_log_id) DO UPDATE SET message = excluded.message, streak_days = excluded.streak_days`,
    )
      .bind(uid(), user.id, logId, msg, streakDays, now)
      .run();
  } else {
    await c.env.DB.prepare('DELETE FROM feed_posts WHERE exercise_log_id = ?').bind(logId).run();
    streakDays = await calcStreakDays(c.env.DB, user.id, jstDate());
  }

  return c.json({ data: { logId, isCompleted, streakDays } });
});
