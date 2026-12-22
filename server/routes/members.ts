import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { RISK_TAGS, type RiskTagCode } from '../../shared/constants';
import { intakeInputSchema, memberInputSchema, memberUpdateSchema, riskTagManualSchema, riskTagReviewSchema } from '../../shared/schemas';
import type {
  Intake,
  KarteRecord,
  MemberDetail,
  MemberDevice,
  MemberListItem,
  MemberRiskTag,
  TimelineItem,
} from '../../shared/types';
import { generateUniqueMemberCode, requireTherapist } from '../lib/auth';
import { loadPrescriptionDetail } from '../lib/prescriptionHelper';
import { ageFrom, fail, jstDate, mediaUrl, nowIso, parseBody, parseJson, randomToken, uid } from '../lib/util';
import { analyzeRiskTags } from '../services/ai';

export const memberRoutes = new Hono<AppEnv>();

const strArr = z.array(z.string());
const painArr = z.array(z.object({ area: z.string(), nrs: z.number() }));
const measArr = z.array(z.object({ item: z.string(), value: z.string(), side: z.string().nullable() }));
const contraArr = z.array(z.object({ name: z.string(), exerciseId: z.string().nullable(), reason: z.string() }));

memberRoutes.get('/risk-tag-definitions', (c) => c.json({ data: RISK_TAGS }));

memberRoutes.get('/members', requireTherapist, async (c) => {
  const q = c.req.query('q')?.trim() ?? '';
  const tag = c.req.query('tag')?.trim() ?? '';

  const rows = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.name_kana, u.nickname, u.member_code, u.birth_date,
       (SELECT MAX(COALESCE(ep.checked_in_at, e.start_at))
        FROM event_participants ep JOIN events e ON e.id = ep.event_id
        WHERE ep.member_id = u.id AND ep.status = 'attended') as last_visit,
       (SELECT COUNT(*) FROM member_risk_tags mrt WHERE mrt.member_id = u.id AND mrt.status = 'suggested') as pending,
       EXISTS(
         SELECT 1 FROM event_participants ep JOIN events e ON e.id = ep.event_id
         WHERE ep.member_id = u.id AND e.type = 'personal' AND e.status != 'cancelled' AND ep.status != 'cancelled'
       ) as has_personal
     FROM users u
     WHERE u.role = 'member'
     ORDER BY u.name_kana ASC, u.name ASC`,
  ).all<{
    id: string;
    name: string;
    name_kana: string | null;
    nickname: string | null;
    member_code: string | null;
    birth_date: string | null;
    last_visit: string | null;
    pending: number;
    has_personal: number;
  }>();

  const tagRows = await c.env.DB.prepare("SELECT member_id, tag_code FROM member_risk_tags WHERE status = 'approved'").all<{
    member_id: string;
    tag_code: RiskTagCode;
  }>();
  const tagMap = new Map<string, RiskTagCode[]>();
  for (const t of tagRows.results) {
    const arr = tagMap.get(t.member_id) ?? [];
    if (!arr.includes(t.tag_code)) arr.push(t.tag_code);
    tagMap.set(t.member_id, arr);
  }

  let list: MemberListItem[] = rows.results.map((r) => ({
    id: r.id,
    name: r.name,
    nameKana: r.name_kana,
    nickname: r.nickname,
    memberCode: r.member_code,
    age: ageFrom(r.birth_date),
    tags: tagMap.get(r.id) ?? [],
    lastVisitAt: r.last_visit,
    pendingSuggestions: r.pending,
    hasPersonal: Boolean(r.has_personal),
  }));

  if (q) {
    const ql = q.toLowerCase();
    list = list.filter(
      (m) =>
        m.name.toLowerCase().includes(ql) ||
        (m.nameKana?.toLowerCase().includes(ql) ?? false) ||
        (m.nickname?.toLowerCase().includes(ql) ?? false) ||
        (m.memberCode?.toLowerCase().includes(ql) ?? false),
    );
  }
  if (tag) {
    list = list.filter((m) => m.tags.includes(tag as RiskTagCode));
  }
  return c.json({ data: list });
});

memberRoutes.post('/members', requireTherapist, async (c) => {
  const user = c.get('user');
  const body = await parseBody(c, memberInputSchema);
  const id = uid();
  const memberCode = await generateUniqueMemberCode(c.env.DB);
  const inviteCode = `inv-${randomToken(12)}`;
  const exp = new Date(Date.now() + 7 * 86400_000).toISOString();
  const now = nowIso();

  await c.env.DB.batch([
    c.env.DB.prepare(
      "INSERT INTO users (id, role, member_code, invite_code, invite_expires_at, name, name_kana, nickname, birth_date, font_scale, created_at, updated_at) VALUES (?, 'member', ?, ?, ?, ?, ?, ?, ?, 'normal', ?, ?)",
    ).bind(id, memberCode, inviteCode, exp, body.name, body.nameKana ?? null, body.nickname ?? body.name.split(/\s+/)[0] ?? body.name, body.birthDate || null, now, now),
    c.env.DB.prepare(
      'INSERT INTO member_profiles (user_id, therapist_id, gender, phone, notes) VALUES (?, ?, ?, ?, ?)',
    ).bind(id, user.id, body.gender ?? null, body.phone ?? null, body.notes ?? null),
  ]);

  return c.json({ data: { id, memberCode, inviteCode } }, 201);
});

memberRoutes.get('/members/:id', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const u = await c.env.DB.prepare(
    `SELECT u.id, u.name, u.name_kana, u.nickname, u.member_code, u.birth_date, u.invite_code, u.invite_expires_at,
            mp.gender, mp.phone, mp.notes
     FROM users u
     LEFT JOIN member_profiles mp ON mp.user_id = u.id
     WHERE u.id = ? AND u.role = 'member'`,
  )
    .bind(id)
    .first<{
      id: string;
      name: string;
      name_kana: string | null;
      nickname: string | null;
      member_code: string | null;
      birth_date: string | null;
      invite_code: string | null;
      invite_expires_at: string | null;
      gender: string | null;
      phone: string | null;
      notes: string | null;
    }>();
  if (!u) fail(404, 'not_found', '参加者が見つかりません');

  const tagRows = await c.env.DB.prepare(
    "SELECT id, tag_code, source, reason, confidence, status, created_at FROM member_risk_tags WHERE member_id = ? AND status != 'rejected' ORDER BY created_at DESC",
  )
    .bind(id)
    .all<{
      id: string;
      tag_code: RiskTagCode;
      source: 'ai' | 'manual';
      reason: string | null;
      confidence: number | null;
      status: 'suggested' | 'approved' | 'rejected';
      created_at: string;
    }>();

  const intakeRow = await c.env.DB.prepare(
    'SELECT * FROM intake_forms WHERE member_id = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(id)
    .first<{
      id: string;
      medical_history: string;
      pain_areas: string;
      symptoms: string | null;
      bp_systolic: number | null;
      bp_diastolic: number | null;
      fall_history: number | null;
      created_at: string;
    }>();

  const karteRow = await c.env.DB.prepare('SELECT * FROM karte_records WHERE member_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(id)
    .first<{
      id: string;
      member_id: string;
      event_id: string | null;
      transcript: string;
      soap_s: string;
      soap_o: string;
      soap_a: string;
      soap_p: string;
      measurements: string;
      contraindications: string;
      ai_generated: number;
      created_at: string;
    }>();

  const activeRx = await c.env.DB.prepare(
    "SELECT id FROM prescriptions WHERE member_id = ? AND status = 'active' ORDER BY created_at DESC LIMIT 1",
  )
    .bind(id)
    .first<{ id: string }>();

  const devRows = await c.env.DB.prepare(
    'SELECT id, label, created_at, last_used_at FROM member_devices WHERE member_id = ? AND revoked_at IS NULL ORDER BY last_used_at DESC',
  )
    .bind(id)
    .all<{ id: string; label: string | null; created_at: string; last_used_at: string }>();

  const tags: MemberRiskTag[] = tagRows.results.map((t) => ({
    id: t.id,
    code: t.tag_code,
    source: t.source,
    reason: t.reason,
    confidence: t.confidence,
    status: t.status,
    createdAt: t.created_at,
  }));

  const latestIntake: Intake | null = intakeRow
    ? {
        id: intakeRow.id,
        medicalHistory: parseJson(intakeRow.medical_history, strArr, []),
        painAreas: parseJson(intakeRow.pain_areas, painArr, []),
        symptoms: intakeRow.symptoms,
        bpSystolic: intakeRow.bp_systolic,
        bpDiastolic: intakeRow.bp_diastolic,
        fallHistory: intakeRow.fall_history,
        createdAt: intakeRow.created_at,
      }
    : null;

  const lastKarte: KarteRecord | null = karteRow
    ? {
        id: karteRow.id,
        memberId: karteRow.member_id,
        eventId: karteRow.event_id,
        transcript: karteRow.transcript,
        soap: { s: karteRow.soap_s, o: karteRow.soap_o, a: karteRow.soap_a, p: karteRow.soap_p },
        measurements: parseJson(karteRow.measurements, measArr, []),
        contraindications: parseJson(karteRow.contraindications, contraArr, []),
        aiGenerated: Boolean(karteRow.ai_generated),
        createdAt: karteRow.created_at,
      }
    : null;

  const devices: MemberDevice[] = devRows.results.map((d) => ({
    id: d.id,
    label: d.label,
    createdAt: d.created_at,
    lastUsedAt: d.last_used_at,
  }));

  const personalRow = await c.env.DB.prepare(
    `SELECT 1 as ok FROM event_participants ep
     JOIN events e ON e.id = ep.event_id
     WHERE ep.member_id = ? AND e.type = 'personal' AND e.status != 'cancelled' AND ep.status != 'cancelled'
     LIMIT 1`,
  )
    .bind(id)
    .first<{ ok: number }>();

  const detail: MemberDetail = {
    id: u.id,
    name: u.name,
    nameKana: u.name_kana,
    nickname: u.nickname,
    memberCode: u.member_code,
    birthDate: u.birth_date,
    age: ageFrom(u.birth_date),
    gender: u.gender,
    phone: u.phone,
    notes: u.notes,
    inviteCode: u.invite_code,
    inviteExpiresAt: u.invite_expires_at,
    hasPersonal: Boolean(personalRow),
    tags,
    latestIntake,
    lastKarte,
    activePrescription: activeRx ? await loadPrescriptionDetail(c.env.DB, activeRx.id) : null,
    devices,
  };
  return c.json({ data: detail });
});

memberRoutes.patch('/members/:id', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const body = await parseBody(c, memberUpdateSchema);
  const now = nowIso();

  const userSets: string[] = [];
  const userVals: unknown[] = [];
  if (body.name !== undefined) {
    userSets.push('name = ?');
    userVals.push(body.name);
  }
  if (body.nameKana !== undefined) {
    userSets.push('name_kana = ?');
    userVals.push(body.nameKana || null);
  }
  if (body.nickname !== undefined) {
    userSets.push('nickname = ?');
    userVals.push(body.nickname || null);
  }
  if (body.birthDate !== undefined) {
    userSets.push('birth_date = ?');
    userVals.push(body.birthDate || null);
  }
  if (userSets.length > 0) {
    userSets.push('updated_at = ?');
    userVals.push(now, id);
    await c.env.DB.prepare(`UPDATE users SET ${userSets.join(', ')} WHERE id = ? AND role = 'member'`)
      .bind(...userVals)
      .run();
  }

  if (body.notes !== undefined || body.phone !== undefined || body.gender !== undefined) {
    const user = c.get('user');
    await c.env.DB.prepare('INSERT OR IGNORE INTO member_profiles (user_id, therapist_id) VALUES (?, ?)')
      .bind(id, user.id)
      .run();
    const profSets: string[] = [];
    const profVals: unknown[] = [];
    if (body.notes !== undefined) {
      profSets.push('notes = ?');
      profVals.push(body.notes || null);
    }
    if (body.phone !== undefined) {
      profSets.push('phone = ?');
      profVals.push(body.phone || null);
    }
    if (body.gender !== undefined) {
      profSets.push('gender = ?');
      profVals.push(body.gender || null);
    }
    if (profSets.length > 0) {
      profVals.push(id);
      await c.env.DB.prepare(`UPDATE member_profiles SET ${profSets.join(', ')} WHERE user_id = ?`)
        .bind(...profVals)
        .run();
    }
  }
  return c.json({ data: { id } });
});

memberRoutes.post('/members/:id/invite', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const inviteCode = `inv-${randomToken(12)}`;
  const exp = new Date(Date.now() + 7 * 86400_000).toISOString();
  await c.env.DB.prepare('UPDATE users SET invite_code = ?, invite_expires_at = ?, updated_at = ? WHERE id = ?')
    .bind(inviteCode, exp, nowIso(), id)
    .run();
  return c.json({ data: { inviteCode, expiresAt: exp } });
});

memberRoutes.delete('/members/:id/devices/:deviceId', requireTherapist, async (c) => {
  await c.env.DB.prepare('UPDATE member_devices SET revoked_at = ? WHERE id = ? AND member_id = ?')
    .bind(nowIso(), c.req.param('deviceId'), c.req.param('id'))
    .run();
  return c.json({ data: { ok: true } });
});

// 統合タイムライン（イベント参加・カルテ・姿勢レポート・処方・自主トレ週次サマリー）
memberRoutes.get('/members/:id/timeline', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const typesFilter = c.req.query('types')?.split(',').filter(Boolean) ?? [];
  const allow = (k: TimelineItem['kind']) => typesFilter.length === 0 || typesFilter.includes(k);

  const items: TimelineItem[] = [];

  if (allow('event')) {
    const evRows = await c.env.DB.prepare(
      `SELECT e.id, e.title, e.type, ep.status, COALESCE(ep.checked_in_at, e.start_at) as occurred_at
       FROM event_participants ep JOIN events e ON e.id = ep.event_id
       WHERE ep.member_id = ? AND ep.status != 'cancelled'`,
    )
      .bind(memberId)
      .all<{ id: string; title: string; type: 'group' | 'personal'; status: 'reserved' | 'waitlisted' | 'cancelled' | 'attended' | 'absent'; occurred_at: string }>();
    for (const r of evRows.results) {
      items.push({ kind: 'event', id: `ev-${r.id}`, occurredAt: r.occurred_at, title: r.title, eventType: r.type, status: r.status });
    }
  }

  if (allow('karte')) {
    const kRows = await c.env.DB.prepare('SELECT id, soap_s, soap_o, soap_a, soap_p, contraindications, created_at FROM karte_records WHERE member_id = ?')
      .bind(memberId)
      .all<{ id: string; soap_s: string; soap_o: string; soap_a: string; soap_p: string; contraindications: string; created_at: string }>();
    for (const r of kRows.results) {
      const contras = parseJson(r.contraindications, contraArr, []).map((x) => x.name);
      items.push({
        kind: 'karte',
        id: r.id,
        occurredAt: r.created_at,
        soap: { s: r.soap_s, o: r.soap_o, a: r.soap_a, p: r.soap_p },
        contraindications: contras,
      });
    }
  }

  if (allow('posture')) {
    const pRows = await c.env.DB.prepare(
      `SELECT pr.id, pr.comment_member, pr.shared_at, pr.created_at,
              pb.front_image_key as bf, pa.front_image_key as af
       FROM posture_reports pr
       JOIN posture_assessments pb ON pb.id = pr.before_id
       JOIN posture_assessments pa ON pa.id = pr.after_id
       WHERE pr.member_id = ?`,
    )
      .bind(memberId)
      .all<{ id: string; comment_member: string; shared_at: string | null; created_at: string; bf: string | null; af: string | null }>();
    for (const r of pRows.results) {
      items.push({
        kind: 'posture',
        id: r.id,
        occurredAt: r.created_at,
        beforeImage: mediaUrl(r.bf),
        afterImage: mediaUrl(r.af),
        summary: r.comment_member,
        shared: Boolean(r.shared_at),
      });
    }
  }

  if (allow('prescription')) {
    const rxRows = await c.env.DB.prepare(
      `SELECT p.id, p.title, p.source, p.created_at,
              (SELECT COUNT(*) FROM prescription_items pi WHERE pi.prescription_id = p.id) as item_count
       FROM prescriptions p WHERE p.member_id = ?`,
    )
      .bind(memberId)
      .all<{ id: string; title: string; source: string; created_at: string; item_count: number }>();
    for (const r of rxRows.results) {
      items.push({ kind: 'prescription', id: r.id, occurredAt: r.created_at, title: r.title, itemCount: r.item_count, source: r.source });
    }
  }

  if (allow('exercise_week')) {
    const logRows = await c.env.DB.prepare(
      'SELECT log_date, is_completed, pain_nrs FROM exercise_logs WHERE member_id = ? ORDER BY log_date DESC LIMIT 60',
    )
      .bind(memberId)
      .all<{ log_date: string; is_completed: number; pain_nrs: number | null }>();

    // 週単位（月曜始まり）に集計
    const byWeek = new Map<string, { days: string[]; pains: number[] }>();
    for (const l of logRows.results) {
      if (!l.is_completed) continue;
      const d = new Date(`${l.log_date}T00:00:00Z`);
      const diff = (d.getUTCDay() + 6) % 7;
      d.setUTCDate(d.getUTCDate() - diff);
      const weekStart = d.toISOString().slice(0, 10);
      const cur = byWeek.get(weekStart) ?? { days: [], pains: [] };
      if (!cur.days.includes(l.log_date)) cur.days.push(l.log_date);
      if (l.pain_nrs !== null) cur.pains.push(l.pain_nrs);
      byWeek.set(weekStart, cur);
    }
    for (const [weekStart, v] of byWeek.entries()) {
      const avgPain = v.pains.length ? Math.round((v.pains.reduce((a, b) => a + b, 0) / v.pains.length) * 10) / 10 : null;
      items.push({
        kind: 'exercise_week',
        id: `week-${weekStart}`,
        occurredAt: `${weekStart}T23:59:59.000Z`,
        weekStart,
        doneDays: v.days.sort(),
        avgPain,
      });
    }
  }

  items.sort((a, b) => b.occurredAt.localeCompare(a.occurredAt));
  return c.json({ data: items });
});

// 問診登録
memberRoutes.post('/members/:id/intake', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const body = await parseBody(c, intakeInputSchema);
  const id = uid();
  await c.env.DB.prepare(
    'INSERT INTO intake_forms (id, member_id, medical_history, pain_areas, symptoms, bp_systolic, bp_diastolic, fall_history, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(
      id,
      memberId,
      JSON.stringify(body.medicalHistory),
      JSON.stringify(body.painAreas),
      body.symptoms ?? null,
      body.bpSystolic,
      body.bpDiastolic,
      body.fallHistory,
      nowIso(),
    )
    .run();
  return c.json({ data: { id } }, 201);
});

// AIリスクタグ分析
memberRoutes.post('/members/:id/risk-tags/analyze', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const intake = await c.env.DB.prepare('SELECT * FROM intake_forms WHERE member_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(memberId)
    .first<{ medical_history: string; pain_areas: string; symptoms: string | null; bp_systolic: number | null; fall_history: number | null }>();
  const karte = await c.env.DB.prepare('SELECT soap_s, soap_o, soap_a FROM karte_records WHERE member_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(memberId)
    .first<{ soap_s: string; soap_o: string; soap_a: string }>();

  const ctx = [
    intake ? `既往歴:${intake.medical_history} 痛み:${intake.pain_areas} 症状:${intake.symptoms ?? ''} 収縮期血圧:${intake.bp_systolic ?? ''} 転倒:${intake.fall_history ?? 0}回` : '',
    karte ? `直近カルテ S:${karte.soap_s} O:${karte.soap_o} A:${karte.soap_a}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const { data, mode } = await analyzeRiskTags(c.env, memberId, ctx || '特記なし');
  const now = nowIso();
  for (const t of data.tags) {
    const exists = await c.env.DB.prepare(
      "SELECT 1 FROM member_risk_tags WHERE member_id = ? AND tag_code = ? AND status IN ('approved','suggested')",
    )
      .bind(memberId, t.code)
      .first();
    if (!exists) {
      await c.env.DB.prepare(
        "INSERT INTO member_risk_tags (id, member_id, tag_code, source, reason, confidence, status, created_at) VALUES (?, ?, ?, 'ai', ?, ?, 'suggested', ?)",
      )
        .bind(uid(), memberId, t.code, t.reason, t.confidence, now)
        .run();
    }
  }
  return c.json({ data: { added: data.tags.length, mode, today: jstDate() } });
});

memberRoutes.post('/members/:id/risk-tags', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const body = await parseBody(c, riskTagManualSchema);
  const id = uid();
  const now = nowIso();
  await c.env.DB.prepare(
    "INSERT INTO member_risk_tags (id, member_id, tag_code, source, reason, status, created_at, reviewed_at) VALUES (?, ?, ?, 'manual', ?, 'approved', ?, ?)",
  )
    .bind(id, memberId, body.tagCode, body.reason ?? 'セラピストにより手動追加', now, now)
    .run();
  return c.json({ data: { id } }, 201);
});

memberRoutes.patch('/risk-tags/:tagId', requireTherapist, async (c) => {
  const body = await parseBody(c, riskTagReviewSchema);
  await c.env.DB.prepare('UPDATE member_risk_tags SET status = ?, reviewed_at = ? WHERE id = ?')
    .bind(body.status, nowIso(), c.req.param('tagId'))
    .run();
  return c.json({ data: { ok: true } });
});

memberRoutes.delete('/members/:id', requireTherapist, async (c) => {
  const memberId = c.req.param('id');
  const existing = await c.env.DB.prepare("SELECT id FROM users WHERE id = ? AND role = 'member'")
    .bind(memberId)
    .first<{ id: string }>();
  if (!existing) fail(404, 'not_found', '参加者が見つかりません');

  await c.env.DB.prepare("DELETE FROM users WHERE id = ? AND role = 'member'").bind(memberId).run();
  return c.json({ data: { ok: true } });
});
