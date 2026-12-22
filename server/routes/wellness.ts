import { Hono } from 'hono';
import {
  dailyConditionInputSchema,
  machineLoadUpsertSchema,
  periodicEvalInputSchema,
  ptEvalInputSchema,
} from '../../shared/schemas';
import type { DailyConditionLog, MachineLoadLog, PeriodicEvaluation, PtEvalRecord } from '../../shared/types';
import type { AppEnv } from '../env';
import { requireMember, requireTherapist } from '../lib/auth';
import { fail, jstDate, nowIso, parseBody, uid } from '../lib/util';
import { createLiveTranscribeToken } from '../services/ai';

export const wellnessRoutes = new Hono<AppEnv>();

interface DailyRow {
  id: string;
  member_id: string;
  log_date: string;
  condition: number | null;
  weather: string | null;
  fatigue: number | null;
  pain_nrs: number | null;
  steps: number | null;
  memo: string | null;
  updated_at: string;
}

interface PeriodicRow {
  id: string;
  member_id: string;
  eval_date: string;
  cs30: number | null;
  grip_r: number | null;
  grip_l: number | null;
  one_leg_r: number | null;
  one_leg_l: number | null;
  tug: number | null;
  ring_test: 'Y' | 'N' | null;
  advice: string | null;
  next_goal: string | null;
  created_at: string;
}

function mapDaily(r: DailyRow): DailyConditionLog {
  return {
    id: r.id,
    memberId: r.member_id,
    logDate: r.log_date,
    condition: r.condition,
    weather: r.weather,
    fatigue: r.fatigue,
    painNrs: r.pain_nrs,
    steps: r.steps,
    memo: r.memo,
    updatedAt: r.updated_at,
  };
}

function mapEval(r: PeriodicRow): PeriodicEvaluation {
  return {
    id: r.id,
    memberId: r.member_id,
    evalDate: r.eval_date,
    cs30: r.cs30,
    gripR: r.grip_r,
    gripL: r.grip_l,
    oneLegR: r.one_leg_r,
    oneLegL: r.one_leg_l,
    tug: r.tug,
    ringTest: r.ring_test,
    advice: r.advice,
    nextGoal: r.next_goal,
    createdAt: r.created_at,
  };
}

// ---------- 参加者: 日次コンディション記録 ----------
wellnessRoutes.get('/me/conditions', requireMember, async (c) => {
  const user = c.get('user');
  const rows = await c.env.DB.prepare(
    `SELECT id, member_id, log_date, condition, weather, fatigue, pain_nrs, steps, memo, updated_at
     FROM daily_condition_logs
     WHERE member_id = ?
     ORDER BY log_date DESC
     LIMIT 30`,
  )
    .bind(user.id)
    .all<DailyRow>();

  return c.json({ data: rows.results.map(mapDaily) });
});

wellnessRoutes.put('/me/conditions/:date', requireMember, async (c) => {
  const user = c.get('user');
  const logDate = c.req.param('date');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(logDate)) {
    fail(400, 'invalid_date', '日付形式が正しくありません');
  }
  const body = await parseBody(c, dailyConditionInputSchema);
  const now = nowIso();
  const id = uid();

  await c.env.DB.prepare(
    `INSERT INTO daily_condition_logs (id, member_id, log_date, condition, weather, fatigue, pain_nrs, steps, memo, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(member_id, log_date) DO UPDATE SET
       condition = excluded.condition,
       weather = excluded.weather,
       fatigue = excluded.fatigue,
       pain_nrs = excluded.pain_nrs,
       steps = excluded.steps,
       memo = excluded.memo,
       updated_at = excluded.updated_at`,
  )
    .bind(id, user.id, logDate, body.condition, body.weather, body.fatigue, body.painNrs, body.steps, body.memo, now, now)
    .run();

  const saved = await c.env.DB.prepare(
    `SELECT id, member_id, log_date, condition, weather, fatigue, pain_nrs, steps, memo, updated_at
     FROM daily_condition_logs WHERE member_id = ? AND log_date = ?`,
  )
    .bind(user.id, logDate)
    .first<DailyRow>();

  if (!saved) fail(500, 'save_failed', '記録の保存に失敗しました');
  return c.json({ data: mapDaily(saved) });
});

// ---------- 参加者: 自分の定期評価結果（日別推移） ----------
wellnessRoutes.get('/me/evaluations', requireMember, async (c) => {
  const user = c.get('user');
  const rows = await c.env.DB.prepare(
    `SELECT id, member_id, eval_date, cs30, grip_r, grip_l, one_leg_r, one_leg_l, tug, ring_test, advice, next_goal, created_at
     FROM periodic_evaluations
     WHERE member_id = ?
     ORDER BY eval_date ASC, created_at ASC`,
  )
    .bind(user.id)
    .all<PeriodicRow>();

  return c.json({ data: rows.results.map(mapEval) });
});

// ---------- セラピスト: 顧客の日次コンディション閲覧 ----------
wellnessRoutes.get('/members/:id/conditions', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const rows = await c.env.DB.prepare(
    `SELECT id, member_id, log_date, condition, weather, fatigue, pain_nrs, steps, memo, updated_at
     FROM daily_condition_logs
     WHERE member_id = ?
     ORDER BY log_date DESC
     LIMIT 30`,
  )
    .bind(memberId)
    .all<DailyRow>();
  return c.json({ data: rows.results.map(mapDaily) });
});

// ---------- セラピスト: 定期評価（体力測定） ----------
wellnessRoutes.get('/members/:id/evaluations', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const rows = await c.env.DB.prepare(
    `SELECT id, member_id, eval_date, cs30, grip_r, grip_l, one_leg_r, one_leg_l, tug, ring_test, advice, next_goal, created_at
     FROM periodic_evaluations
     WHERE member_id = ?
     ORDER BY eval_date DESC, created_at DESC
     LIMIT 30`,
  )
    .bind(memberId)
    .all<PeriodicRow>();
  return c.json({ data: rows.results.map(mapEval) });
});

wellnessRoutes.post('/members/:id/evaluations', requireTherapist, async (c) => {
  const user = c.get('user');
  const memberId = c.req.param('id');
  const body = await parseBody(c, periodicEvalInputSchema);
  const id = uid();
  const now = nowIso();
  const evalDate = body.evalDate || jstDate();

  await c.env.DB.prepare(
    `INSERT INTO periodic_evaluations
      (id, member_id, therapist_id, eval_date, cs30, grip_r, grip_l, one_leg_r, one_leg_l, tug, ring_test, advice, next_goal, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      memberId,
      user.id,
      evalDate,
      body.cs30,
      body.gripR,
      body.gripL,
      body.oneLegR,
      body.oneLegL,
      body.tug,
      body.ringTest ?? null,
      body.advice,
      body.nextGoal,
      now,
    )
    .run();

  const saved = await c.env.DB.prepare(
    `SELECT id, member_id, eval_date, cs30, grip_r, grip_l, one_leg_r, one_leg_l, tug, ring_test, advice, next_goal, created_at
     FROM periodic_evaluations WHERE id = ?`,
  )
    .bind(id)
    .first<PeriodicRow>();
  if (!saved) fail(500, 'save_failed', '定期評価の保存に失敗しました');
  return c.json({ data: mapEval(saved) }, 201);
});

wellnessRoutes.delete('/evaluations/:evalId', requireTherapist, async (c) => {
  const evalId = c.req.param('evalId');
  await c.env.DB.prepare('DELETE FROM periodic_evaluations WHERE id = ?').bind(evalId).run();
  return c.json({ data: { deleted: true } });
});

// ---------- パーソナル: 理学的検査メモ（PT評価） ----------
wellnessRoutes.get('/members/:id/pt-evals', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const rows = await c.env.DB.prepare(
    'SELECT id, member_id, event_id, eval_date, note, created_at FROM personal_pt_evals WHERE member_id = ? ORDER BY eval_date DESC, created_at DESC',
  )
    .bind(memberId)
    .all<{ id: string; member_id: string; event_id: string | null; eval_date: string; note: string; created_at: string }>()
    .catch(() => ({ results: [] }));

  const data: PtEvalRecord[] = rows.results.map((r) => ({
    id: r.id,
    memberId: r.member_id,
    eventId: r.event_id,
    evalDate: r.eval_date,
    note: r.note,
    createdAt: r.created_at,
  }));
  return c.json({ data });
});

wellnessRoutes.post('/members/:id/pt-evals', requireTherapist, async (c) => {
  const user = c.get('user');
  const memberId = c.req.param('id');
  const body = await parseBody(c, ptEvalInputSchema);
  const id = uid();
  const now = nowIso();
  await c.env.DB.prepare(
    'INSERT INTO personal_pt_evals (id, member_id, event_id, eval_date, note, created_by, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(id, memberId, body.eventId ?? null, body.evalDate, body.note, user.id, now)
    .run();

  const data: PtEvalRecord = {
    id,
    memberId,
    eventId: body.eventId ?? null,
    evalDate: body.evalDate,
    note: body.note,
    createdAt: now,
  };
  return c.json({ data }, 201);
});

wellnessRoutes.delete('/members/:id/pt-evals/:evalId', requireTherapist, async (c) => {
  await c.env.DB.prepare('DELETE FROM personal_pt_evals WHERE id = ? AND member_id = ?')
    .bind(c.req.param('evalId'), c.req.param('id'))
    .run();
  return c.json({ data: { deleted: true } });
});

// ---------- パーソナル: トレーニングマシン負荷記録（PSPO主要マシン） ----------
wellnessRoutes.get('/members/:id/machine-loads', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const rows = await c.env.DB.prepare(
    'SELECT machine_id, log_date, load_value, updated_at FROM machine_load_logs WHERE member_id = ? ORDER BY log_date ASC',
  )
    .bind(memberId)
    .all<{ machine_id: string; log_date: string; load_value: string; updated_at: string }>()
    .catch(() => ({ results: [] }));

  const data: MachineLoadLog[] = rows.results.map((r) => ({
    machineId: r.machine_id,
    logDate: r.log_date,
    loadValue: r.load_value,
    updatedAt: r.updated_at,
  }));
  return c.json({ data });
});

wellnessRoutes.put('/members/:id/machine-loads', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const body = await parseBody(c, machineLoadUpsertSchema);
  const now = nowIso();

  if (body.loadValue === '') {
    await c.env.DB.prepare(
      'DELETE FROM machine_load_logs WHERE member_id = ? AND machine_id = ? AND log_date = ?',
    )
      .bind(memberId, body.machineId, body.logDate)
      .run();
  } else {
    await c.env.DB.prepare(
      `INSERT INTO machine_load_logs (id, member_id, machine_id, log_date, load_value, updated_at)
       VALUES (?, ?, ?, ?, ?, ?)
       ON CONFLICT(member_id, machine_id, log_date) DO UPDATE SET
         load_value = excluded.load_value,
         updated_at = excluded.updated_at`,
    )
      .bind(uid(), memberId, body.machineId, body.logDate, body.loadValue, now)
      .run();
  }

  return c.json({
    data: { machineId: body.machineId, logDate: body.logDate, loadValue: body.loadValue, updatedAt: now },
  });
});

// ---------- Gemini Live API: リアルタイム文字起こし用短命トークン発行 ----------
wellnessRoutes.post('/ai/live-token', requireTherapist, async (c) => {
  try {
    const data = await createLiveTranscribeToken(c.env);
    return c.json({ data });
  } catch (ex) {
    const msg = ex instanceof Error ? ex.message : 'トークン発行に失敗しました';
    fail(502, 'live_token_error', msg);
  }
});

