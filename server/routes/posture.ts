import { Hono } from 'hono';
import type { AppEnv } from '../env';
import { aiCompareSchema, aiPostureSchema, postureInputSchema, postureReportInputSchema } from '../../shared/schemas';
import type { MemberPostureView, PostureAssessment, PostureReport } from '../../shared/types';
import { requireAuth, requireMember, requireTherapist } from '../lib/auth';
import { fail, mediaUrl, nowIso, parseBody, parseJson, uid } from '../lib/util';
import { analyzePosture, comparePosture } from '../services/ai';

export const postureRoutes = new Hono<AppEnv>();

const MAX_UPLOAD_BYTES = 10 * 1024 * 1024;
const ALLOWED_MIME = new Set(['image/jpeg', 'image/png', 'image/webp', 'audio/webm', 'audio/mp4', 'audio/ogg', 'audio/mpeg']);

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8Array(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

postureRoutes.post('/media/upload', requireTherapist, async (c) => {
  const form = await c.req.formData();
  const file = form.get('file');
  const memberId = form.get('memberId');
  const kind = form.get('kind');

  if (!(file instanceof File)) fail(400, 'missing_file', 'ファイルが指定されていません');
  if (file.size > MAX_UPLOAD_BYTES) fail(400, 'too_large', 'ファイルサイズは10MB以下にしてください');
  const mime = file.type || 'image/jpeg';
  if (!ALLOWED_MIME.has(mime)) fail(400, 'unsupported_type', '対応していないファイル形式です');

  const k = kind === 'audio' || kind === 'illustration' ? kind : 'posture';
  const owner = typeof memberId === 'string' && memberId ? memberId : null;
  const ext = mime.split('/')[1]?.replace('mpeg', 'mp3') ?? 'bin';
  const key = `${k}/${owner ?? 'common'}/${uid()}.${ext}`;
  const buf = await file.arrayBuffer();
  const now = nowIso();

  if (c.env.MEDIA) {
    await c.env.MEDIA.put(key, buf, { httpMetadata: { contentType: mime } });
  } else {
    // R2 未設定時は D1 の media_blobs テーブルへ保存（アプリを止めずに永続化）
    await c.env.DB.prepare(
      'INSERT INTO media_blobs (key, data_base64, created_at) VALUES (?, ?, ?)',
    )
      .bind(key, arrayBufferToBase64(buf), now)
      .run();
  }

  await c.env.DB.prepare(
    'INSERT INTO media_objects (key, owner_member_id, kind, mime, size, created_at) VALUES (?, ?, ?, ?, ?, ?)',
  )
    .bind(key, owner, k, mime, file.size, now)
    .run();

  return c.json({ data: { key, url: mediaUrl(key) } }, 201);
});

postureRoutes.get('/media/:key', requireAuth, async (c) => {
  const user = c.get('user');
  const key = decodeURIComponent(c.req.param('key'));
  const meta = await c.env.DB.prepare('SELECT owner_member_id, kind, mime FROM media_objects WHERE key = ?')
    .bind(key)
    .first<{ owner_member_id: string | null; kind: string; mime: string }>();
  if (!meta) fail(404, 'not_found', 'メディアが見つかりません');

  if (user.role === 'member' && meta.kind !== 'illustration' && meta.owner_member_id !== user.id) {
    fail(403, 'forbidden', 'この画像を表示する権限がありません');
  }

  if (c.env.MEDIA) {
    const obj = await c.env.MEDIA.get(key);
    if (!obj) fail(404, 'not_found', 'メディア実体が見つかりません');
    return new Response(obj.body, {
      headers: {
        'Content-Type': meta.mime || obj.httpMetadata?.contentType || 'application/octet-stream',
        'Cache-Control': 'private, max-age=3600',
      },
    });
  }

  const blob = await c.env.DB.prepare('SELECT data_base64 FROM media_blobs WHERE key = ?')
    .bind(key)
    .first<{ data_base64: string }>();
  if (!blob) fail(404, 'not_found', 'メディア実体が見つかりません');

  const bytes = base64ToUint8Array(blob.data_base64);
  return new Response(bytes.buffer as ArrayBuffer, {
    headers: {
      'Content-Type': meta.mime || 'application/octet-stream',
      'Cache-Control': 'private, max-age=3600',
    },
  });
});

interface PostureRow {
  id: string;
  member_id: string;
  event_id: string | null;
  phase: 'before' | 'after' | 'single';
  front_image_key: string | null;
  side_image_key: string | null;
  back_image_key: string | null;
  raise_front_image_key: string | null;
  raise_side_image_key: string | null;
  raise_back_image_key: string | null;
  analysis: string | null;
  created_at: string;
}

function mapPosture(r: PostureRow): PostureAssessment {
  let analysis = null;
  if (r.analysis) {
    try {
      const parsed = aiPostureSchema.safeParse(JSON.parse(r.analysis));
      if (parsed.success) analysis = parsed.data;
    } catch {
      analysis = null;
    }
  }
  return {
    id: r.id,
    memberId: r.member_id,
    eventId: r.event_id,
    phase: r.phase,
    frontImageUrl: mediaUrl(r.front_image_key),
    sideImageUrl: mediaUrl(r.side_image_key),
    backImageUrl: mediaUrl(r.back_image_key ?? null),
    raiseFrontImageUrl: mediaUrl(r.raise_front_image_key ?? null),
    raiseSideImageUrl: mediaUrl(r.raise_side_image_key ?? null),
    raiseBackImageUrl: mediaUrl(r.raise_back_image_key ?? null),
    analysis,
    createdAt: r.created_at,
  };
}

postureRoutes.post('/members/:id/postures', requireTherapist, async (c) => {
  const user = c.get('user');
  const memberId = c.req.param('id');
  const body = await parseBody(c, postureInputSchema);
  const hasAny =
    body.frontImageKey ||
    body.sideImageKey ||
    body.backImageKey ||
    body.raiseFrontImageKey ||
    body.raiseSideImageKey ||
    body.raiseBackImageKey;
  if (!hasAny) {
    fail(400, 'missing_image', '少なくとも1枚の姿勢写真を登録してください');
  }
  const id = uid();
  await c.env.DB.prepare(
    `INSERT INTO posture_assessments
     (id, member_id, event_id, phase, front_image_key, side_image_key, back_image_key, raise_front_image_key, raise_side_image_key, raise_back_image_key, created_by, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      id,
      memberId,
      body.eventId,
      body.phase,
      body.frontImageKey,
      body.sideImageKey,
      body.backImageKey ?? null,
      body.raiseFrontImageKey ?? null,
      body.raiseSideImageKey ?? null,
      body.raiseBackImageKey ?? null,
      user.id,
      nowIso(),
    )
    .run();

  const row = await c.env.DB.prepare('SELECT * FROM posture_assessments WHERE id = ?').bind(id).first<PostureRow>();
  if (!row) fail(500, 'db_error', '登録に失敗しました');
  return c.json({ data: mapPosture(row) }, 201);
});

postureRoutes.post('/postures/:id/analyze', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const row = await c.env.DB.prepare('SELECT * FROM posture_assessments WHERE id = ?').bind(id).first<PostureRow>();
  if (!row) fail(404, 'not_found', '姿勢データが見つかりません');

  const intake = await c.env.DB.prepare('SELECT symptoms, pain_areas FROM intake_forms WHERE member_id = ? ORDER BY created_at DESC LIMIT 1')
    .bind(row.member_id)
    .first<{ symptoms: string | null; pain_areas: string }>();
  const personalIntake = await c.env.DB.prepare('SELECT data_json FROM personal_intakes WHERE member_id = ?')
    .bind(row.member_id)
    .first<{ data_json: string }>()
    .catch(() => null);

  const summary = [
    intake ? `痛み:${intake.pain_areas} 症状:${intake.symptoms ?? ''}` : '',
    personalIntake ? `パーソナル問診:${personalIntake.data_json}` : '',
  ]
    .filter(Boolean)
    .join('\n');

  const { data, mode } = await analyzePosture(
    c.env,
    row.member_id,
    {
      frontKey: row.front_image_key,
      sideKey: row.side_image_key,
      backKey: row.back_image_key,
      raiseFrontKey: row.raise_front_image_key,
      raiseSideKey: row.raise_side_image_key,
      raiseBackKey: row.raise_back_image_key,
    },
    summary,
  );
  await c.env.DB.prepare('UPDATE posture_assessments SET analysis = ? WHERE id = ?').bind(JSON.stringify(data), id).run();

  const now = nowIso();
  for (const t of data.riskTags) {
    const exists = await c.env.DB.prepare(
      "SELECT 1 FROM member_risk_tags WHERE member_id = ? AND tag_code = ? AND status IN ('approved','suggested')",
    )
      .bind(row.member_id, t.code)
      .first();
    if (!exists) {
      await c.env.DB.prepare(
        "INSERT INTO member_risk_tags (id, member_id, tag_code, source, source_ref, reason, confidence, status, created_at) VALUES (?, ?, ?, 'ai', ?, ?, ?, 'suggested', ?)",
      )
        .bind(uid(), row.member_id, t.code, id, t.reason, t.confidence, now)
        .run();
    }
  }

  const updated = await c.env.DB.prepare('SELECT * FROM posture_assessments WHERE id = ?').bind(id).first<PostureRow>();
  return c.json({ data: { assessment: updated ? mapPosture(updated) : null, mode } });
});

postureRoutes.get('/members/:id/postures', requireTherapist, async (c) => {
  const rows = await c.env.DB.prepare('SELECT * FROM posture_assessments WHERE member_id = ? ORDER BY created_at DESC')
    .bind(c.req.param('id'))
    .all<PostureRow>();
  return c.json({ data: rows.results.map(mapPosture) });
});

// 本人向け: 分析済みを含む自分の姿勢評価をリアルタイムで取得（PT専用詳細・リスクタグは除外）
postureRoutes.get('/me/postures', requireMember, async (c) => {
  const user = c.get('user');
  const rows = await c.env.DB.prepare(
    'SELECT * FROM posture_assessments WHERE member_id = ? ORDER BY created_at DESC LIMIT 20',
  )
    .bind(user.id)
    .all<PostureRow>();

  const list: MemberPostureView[] = rows.results.map((r) => {
    const mapped = mapPosture(r);
    return {
      id: mapped.id,
      phase: mapped.phase,
      frontImageUrl: mapped.frontImageUrl,
      sideImageUrl: mapped.sideImageUrl,
      backImageUrl: mapped.backImageUrl,
      raiseFrontImageUrl: mapped.raiseFrontImageUrl,
      raiseSideImageUrl: mapped.raiseSideImageUrl,
      raiseBackImageUrl: mapped.raiseBackImageUrl,
      summaryMember: mapped.analysis?.summaryMember ?? null,
      scores: mapped.analysis?.scores ?? null,
      createdAt: mapped.createdAt,
    };
  });
  return c.json({ data: list });
});

async function loadPostureReport(db: D1Database, reportId: string): Promise<PostureReport | null> {
  const r = await db
    .prepare(
      `SELECT pr.*, u.name as member_name, e.title as event_title
       FROM posture_reports pr
       JOIN users u ON u.id = pr.member_id
       LEFT JOIN events e ON e.id = pr.event_id
       WHERE pr.id = ?`,
    )
    .bind(reportId)
    .first<{
      id: string;
      member_id: string;
      member_name: string;
      event_id: string | null;
      event_title: string | null;
      before_id: string;
      after_id: string;
      comment_member: string;
      comment_therapist: string;
      metrics_diff: string;
      shared_at: string | null;
      created_at: string;
    }>();
  if (!r) return null;

  const before = await db.prepare('SELECT * FROM posture_assessments WHERE id = ?').bind(r.before_id).first<PostureRow>();
  const after = await db.prepare('SELECT * FROM posture_assessments WHERE id = ?').bind(r.after_id).first<PostureRow>();
  if (!before || !after) return null;

  const diffSchema = aiCompareSchema.shape.metricsDiff;
  return {
    id: r.id,
    memberId: r.member_id,
    memberName: r.member_name,
    eventId: r.event_id,
    eventTitle: r.event_title,
    before: mapPosture(before),
    after: mapPosture(after),
    commentMember: r.comment_member,
    commentTherapist: r.comment_therapist,
    metricsDiff: parseJson(r.metrics_diff, diffSchema, {
      head_forward: 0,
      shoulder_tilt: 0,
      pelvic_tilt: 0,
      kyphosis: 0,
      knee_alignment: 0,
    }),
    sharedAt: r.shared_at,
    createdAt: r.created_at,
  };
}

postureRoutes.post('/posture-reports', requireTherapist, async (c) => {
  const body = await parseBody(c, postureReportInputSchema);
  const beforeRow = await c.env.DB.prepare('SELECT * FROM posture_assessments WHERE id = ?').bind(body.beforeId).first<PostureRow>();
  const afterRow = await c.env.DB.prepare('SELECT * FROM posture_assessments WHERE id = ?').bind(body.afterId).first<PostureRow>();
  if (!beforeRow || !afterRow) fail(404, 'not_found', '比較対象の姿勢データが見つかりません');
  if (beforeRow.member_id !== afterRow.member_id) fail(400, 'mismatch', '同一参加者の姿勢データを選択してください');

  const before = mapPosture(beforeRow);
  const after = mapPosture(afterRow);

  const { data, mode } = await comparePosture(
    c.env,
    beforeRow.member_id,
    { frontKey: beforeRow.front_image_key, sideKey: beforeRow.side_image_key, analysis: before.analysis },
    { frontKey: afterRow.front_image_key, sideKey: afterRow.side_image_key, analysis: after.analysis },
  );

  const id = uid();
  await c.env.DB.prepare(
    'INSERT INTO posture_reports (id, member_id, event_id, before_id, after_id, comment_member, comment_therapist, metrics_diff, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
  )
    .bind(
      id,
      beforeRow.member_id,
      afterRow.event_id ?? beforeRow.event_id,
      beforeRow.id,
      afterRow.id,
      data.commentMember,
      data.commentTherapist,
      JSON.stringify(data.metricsDiff),
      nowIso(),
    )
    .run();

  const report = await loadPostureReport(c.env.DB, id);
  return c.json({ data: { report, mode } }, 201);
});

postureRoutes.get('/posture-reports/:id', requireAuth, async (c) => {
  const user = c.get('user');
  const report = await loadPostureReport(c.env.DB, c.req.param('id'));
  if (!report) fail(404, 'not_found', 'レポートが見つかりません');
  if (user.role === 'member' && (report.memberId !== user.id || !report.sharedAt)) {
    fail(403, 'forbidden', 'このレポートを閲覧する権限がありません');
  }
  return c.json({ data: report });
});

postureRoutes.post('/posture-reports/:id/share', requireTherapist, async (c) => {
  const id = c.req.param('id');
  const now = nowIso();
  await c.env.DB.prepare('UPDATE posture_reports SET shared_at = COALESCE(shared_at, ?) WHERE id = ?').bind(now, id).run();
  return c.json({ data: { sharedAt: now } });
});

postureRoutes.get('/me/posture-reports', requireMember, async (c) => {
  const user = c.get('user');
  const rows = await c.env.DB.prepare(
    'SELECT id FROM posture_reports WHERE member_id = ? AND shared_at IS NOT NULL ORDER BY created_at DESC',
  )
    .bind(user.id)
    .all<{ id: string }>();

  const list: PostureReport[] = [];
  for (const r of rows.results) {
    const rep = await loadPostureReport(c.env.DB, r.id);
    if (rep) list.push(rep);
  }
  return c.json({ data: list });
});
