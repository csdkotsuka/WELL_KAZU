import { Hono } from 'hono';
import { z } from 'zod';
import type { AppEnv } from '../env';
import { karteSaveSchema, karteStructureSchema } from '../../shared/schemas';
import { requireTherapist } from '../lib/auth';
import { fail, nowIso, parseBody, uid } from '../lib/util';
import { structureKarte, transcribeAudio } from '../services/ai';

export const karteRoutes = new Hono<AppEnv>();

const transcribeInput = z.object({ audioKey: z.string().min(1) });

karteRoutes.post('/karte/structure', requireTherapist, async (c) => {
  const body = await parseBody(c, karteStructureSchema);
  const exRows = await c.env.DB.prepare('SELECT id, name FROM exercises').all<{ id: string; name: string }>();
  const { data, mode } = await structureKarte(c.env, body.memberId, body.transcript, exRows.results);
  return c.json({ data: { ...data, mode } });
});

karteRoutes.post('/karte/transcribe', requireTherapist, async (c) => {
  const body = await parseBody(c, transcribeInput);
  const res = await transcribeAudio(c.env, body.audioKey);
  return c.json({ data: res });
});

karteRoutes.post('/members/:id/karte', requireTherapist, async (c) => {
  const user = c.get('user');
  const memberId = c.req.param('id');
  const body = await parseBody(c, karteSaveSchema);
  const id = uid();
  const now = nowIso();

  await c.env.DB.prepare(
    `INSERT INTO karte_records (id, member_id, therapist_id, event_id, transcript, audio_key, soap_s, soap_o, soap_a, soap_p, measurements, contraindications, ai_generated, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      memberId,
      user.id,
      body.eventId,
      body.transcript,
      body.audioKey,
      body.soap.s,
      body.soap.o,
      body.soap.a,
      body.soap.p,
      JSON.stringify(body.measurements),
      JSON.stringify(body.contraindications),
      body.aiGenerated ? 1 : 0,
      now,
      now,
    )
    .run();

  for (const tagCode of body.approvedTags) {
    const exists = await c.env.DB.prepare(
      "SELECT 1 FROM member_risk_tags WHERE member_id = ? AND tag_code = ? AND status = 'approved'",
    )
      .bind(memberId, tagCode)
      .first();
    if (!exists) {
      await c.env.DB.prepare(
        "INSERT INTO member_risk_tags (id, member_id, tag_code, source, source_ref, reason, status, created_at, reviewed_at) VALUES (?, ?, ?, 'ai', ?, '音声カルテの評価から承認', 'approved', ?, ?)",
      )
        .bind(uid(), memberId, tagCode, id, now, now)
        .run();
    }
  }

  return c.json({ data: { id } }, 201);
});

karteRoutes.get('/karte/:id', requireTherapist, async (c) => {
  const r = await c.env.DB.prepare('SELECT * FROM karte_records WHERE id = ?')
    .bind(c.req.param('id'))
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
  if (!r) fail(404, 'not_found', 'カルテが見つかりません');
  return c.json({
    data: {
      id: r.id,
      memberId: r.member_id,
      eventId: r.event_id,
      transcript: r.transcript,
      soap: { s: r.soap_s, o: r.soap_o, a: r.soap_a, p: r.soap_p },
      measurements: JSON.parse(r.measurements),
      contraindications: JSON.parse(r.contraindications),
      aiGenerated: Boolean(r.ai_generated),
      createdAt: r.created_at,
    },
  });
});
