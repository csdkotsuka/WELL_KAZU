import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { z } from 'zod';
import type { Env } from '../env';
import { DEFAULT_GEMINI_MODEL, RISK_TAGS } from '../../shared/constants';
import {
  aiCompareSchema,
  aiKarteSchema,
  aiPostureSchema,
  aiPrescriptionSchema,
  aiRiskSchema,
  aiTranscribeSchema,
  type AiCompare,
  type AiKarte,
  type AiPosture,
  type AiPrescription,
  type AiRisk,
} from '../../shared/schemas';
import { nowIso, uid } from '../lib/util';

type JobKind = 'posture' | 'compare' | 'karte' | 'risk' | 'prescription' | 'transcribe';

export function getModelName(env: Env): string {
  return env.GEMINI_MODEL || DEFAULT_GEMINI_MODEL;
}

export function isAiConfigured(env: Env): boolean {
  return Boolean(env.GEMINI_API_KEY && env.GEMINI_API_KEY.trim().length > 0);
}

async function logJob(
  db: D1Database,
  kind: JobKind,
  memberId: string | null,
  model: string,
  status: 'ok' | 'error' | 'mock',
  latencyMs: number,
  error?: string,
): Promise<void> {
  try {
    await db
      .prepare('INSERT INTO ai_jobs (id, kind, member_id, model, status, latency_ms, error, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(uid(), kind, memberId, model, status, latencyMs, error ? error.slice(0, 300) : null, nowIso())
      .run();
  } catch {
    // 監査ログ失敗は本体処理を止めない
  }
}

function arrayBufferToBase64(buf: ArrayBuffer): string {
  const bytes = new Uint8Array(buf);
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

async function loadMediaInlinePart(
  env: Env,
  key: string | null,
): Promise<{ inlineData: { mimeType: string; data: string } } | null> {
  if (!key) return null;
  if (env.MEDIA) {
    const obj = await env.MEDIA.get(key);
    if (!obj) return null;
    const buf = await obj.arrayBuffer();
    const mimeType = obj.httpMetadata?.contentType || 'image/jpeg';
    return { inlineData: { mimeType, data: arrayBufferToBase64(buf) } };
  }
  const blob = await env.DB.prepare('SELECT data_base64 FROM media_blobs WHERE key = ?')
    .bind(key)
    .first<{ data_base64: string }>()
    .catch(() => null);
  if (!blob) return null;
  const meta = await env.DB.prepare('SELECT mime FROM media_objects WHERE key = ?')
    .bind(key)
    .first<{ mime: string }>()
    .catch(() => null);
  return { inlineData: { mimeType: meta?.mime || 'image/jpeg', data: blob.data_base64 } };
}

async function callGeminiStructured<S extends z.ZodType>(
  env: Env,
  kind: JobKind,
  memberId: string | null,
  contents: Array<string | { inlineData: { mimeType: string; data: string } }>,
  schema: S,
  mockFn: () => z.infer<S>,
): Promise<{ data: z.infer<S>; mode: 'gemini' | 'mock' }> {
  const model = getModelName(env);
  const start = Date.now();

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    const data = mockFn();
    await logJob(env.DB, kind, memberId, model, 'mock', Date.now() - start);
    return { data, mode: 'mock' };
  }

  try {
    const ai = new GoogleGenAI({ apiKey });
    const jsonSchema = z.toJSONSchema(schema);
    const resp = await ai.models.generateContent({
      model,
      contents,
      config: {
        responseMimeType: 'application/json',
        responseJsonSchema: jsonSchema,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
    const text = resp.text ?? '{}';
    const parsed = schema.parse(JSON.parse(text));
    await logJob(env.DB, kind, memberId, model, 'ok', Date.now() - start);
    return { data: parsed, mode: 'gemini' };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'unknown error';
    await logJob(env.DB, kind, memberId, model, 'error', Date.now() - start, msg);
    // APIキー不正や一時障害時も臨床フローを止めないようモックへフォールバックせずエラーを投げるか選択できるが、
    // デモ安定性のためフォールバックせず明示的に返す方がよい場合もある。ここではエラーを投げる。
    throw err;
  }
}

const TAG_LIST_PROMPT = RISK_TAGS.map((t) => `${t.code}: ${t.label}（回避: ${t.avoidMoves.join('・')}）`).join('\n');

export interface PostureImageKeys {
  frontKey: string | null;
  sideKey: string | null;
  backKey?: string | null;
  raiseFrontKey?: string | null;
  raiseSideKey?: string | null;
  raiseBackKey?: string | null;
}

export async function analyzePosture(
  env: Env,
  memberId: string,
  images: PostureImageKeys,
  intakeSummary: string,
): Promise<{ data: AiPosture; mode: 'gemini' | 'mock' }> {
  const parts: Array<string | { inlineData: { mimeType: string; data: string } }> = [
    `あなたは理学療法士の姿勢評価支援AIです。提供された姿勢写真（正面・側面・背面・両上肢挙上 正面/側面/背面のうち提出されたもの）と問診内容から、姿勢の偏位スコア（0=理想的〜10=著しい偏位）、所見（肩甲骨や胸椎可動域・左右差を含む）、推奨リスクタグをJSONで返してください。
個人名は出力しないでください。利用可能なリスクタグコード:
${TAG_LIST_PROMPT}

問診要約: ${intakeSummary || '特記なし'}`,
  ];

  const entries: Array<[string, string | null | undefined]> = [
    ['【正面】', images.frontKey],
    ['【側面】', images.sideKey],
    ['【背面】', images.backKey],
    ['【両上肢挙上・正面】', images.raiseFrontKey],
    ['【両上肢挙上・側面】', images.raiseSideKey],
    ['【両上肢挙上・背面】', images.raiseBackKey],
  ];
  for (const [label, key] of entries) {
    if (!key) continue;
    const part = await loadMediaInlinePart(env, key);
    if (part) parts.push(label, part);
  }

  return callGeminiStructured(env, 'posture', memberId, parts, aiPostureSchema, () => {
    const hasKnee = intakeSummary.includes('膝');
    const hasLumbar = intakeSummary.includes('腰') || intakeSummary.includes('丸') || intakeSummary.includes('猫背');
    const hasShoulder = intakeSummary.includes('肩') || Boolean(images.raiseFrontKey || images.raiseSideKey || images.raiseBackKey);
    const riskTags: AiPosture['riskTags'] = [];
    if (hasKnee) riskTags.push({ code: 'knee', reason: '問診に膝痛の記載および立位アライメントの軽度内反傾向', confidence: 0.86 });
    if (hasLumbar) riskTags.push({ code: 'lumbar_kyphosis', reason: '側面像で胸椎後弯と頭部前方突出の傾向', confidence: 0.82 });
    if (hasShoulder && intakeSummary.includes('肩')) riskTags.push({ code: 'shoulder', reason: '両上肢挙上時の肩甲帯左右差および問診の肩こりの記載', confidence: 0.78 });
    if (riskTags.length === 0) riskTags.push({ code: 'balance', reason: '軽度の骨盤前後傾差が見られるため立位時の安全確認を推奨', confidence: 0.65 });
    return {
      scores: {
        head_forward: hasLumbar ? 6 : 3,
        shoulder_tilt: hasShoulder ? 5 : 3,
        pelvic_tilt: 4,
        kyphosis: hasLumbar ? 7 : 3,
        knee_alignment: hasKnee ? 6 : 2,
      },
      findings: [
        '耳垂が肩峰よりやや前方に位置しています（頭部前方突出の傾向）。',
        hasLumbar ? '胸椎の後弯がやや強く、肩が前方に巻き込みやすい姿勢です。' : '左右の肩の高さは概ね均等です。',
        hasShoulder ? '両上肢挙上時の肩甲骨の動きと腰椎の代償伸展を継続確認すると有効です。' : '下肢のアライメントは概ね良好です。',
      ],
      riskTags,
    };
  });
}

export async function comparePosture(
  env: Env,
  memberId: string,
  before: { frontKey: string | null; sideKey: string | null; analysis: AiPosture | null },
  after: { frontKey: string | null; sideKey: string | null; analysis: AiPosture | null },
): Promise<{ data: AiCompare; mode: 'gemini' | 'mock' }> {
  const parts: Array<string | { inlineData: { mimeType: string; data: string } }> = [
    `あなたは理学療法士です。指導前（Before）と指導後（After）の姿勢写真と分析結果を比較し、参加者向けのやさしい解説とセラピスト向けの専門的所見をJSONで出力してください。
Before分析: ${JSON.stringify(before.analysis ?? {})}
After分析: ${JSON.stringify(after.analysis ?? {})}`,
  ];
  const bf = await loadMediaInlinePart(env, before.frontKey);
  const bs = await loadMediaInlinePart(env, before.sideKey);
  const af = await loadMediaInlinePart(env, after.frontKey);
  const as = await loadMediaInlinePart(env, after.sideKey);
  if (bf) parts.push('【Before 正面】', bf);
  if (bs) parts.push('【Before 側面】', bs);
  if (af) parts.push('【After 正面】', af);
  if (as) parts.push('【After 側面】', as);

  return callGeminiStructured(env, 'compare', memberId, parts, aiCompareSchema, () => {
    const b = before.analysis?.scores ?? { head_forward: 5, shoulder_tilt: 3, pelvic_tilt: 4, kyphosis: 5, knee_alignment: 4 };
    const a = after.analysis?.scores ?? { head_forward: 3, shoulder_tilt: 2, pelvic_tilt: 3, kyphosis: 3, knee_alignment: 3 };
    return {
      commentMember:
        '体操のあと、背中がすっと伸びて、頭の位置が体の真上に近づきました！胸が開いて呼吸もしやすくなっています。この良い姿勢を保つために、おうちでも胸を開くストレッチを続けてみましょう。',
      commentTherapist:
        '指導後は胸椎伸展および頭部前方突出（FHP）の軽減を認める。肩峰-耳垂間の垂直距離が短縮し、立位重心線の安定性が向上。',
      improvements: ['耳と肩のラインが一直線に近づいた', '背中の丸まりが軽減し胸が開いた', '左右の肩の傾きが整った'],
      metricsDiff: {
        head_forward: a.head_forward - b.head_forward,
        shoulder_tilt: a.shoulder_tilt - b.shoulder_tilt,
        pelvic_tilt: a.pelvic_tilt - b.pelvic_tilt,
        kyphosis: a.kyphosis - b.kyphosis,
        knee_alignment: a.knee_alignment - b.knee_alignment,
      },
    };
  });
}

export async function structureKarte(
  env: Env,
  memberId: string,
  transcript: string,
  exercises: { id: string; name: string }[],
): Promise<{ data: AiKarte; mode: 'gemini' | 'mock' }> {
  const exList = exercises.map((e) => `${e.id}: ${e.name}`).join('\n');
  const prompt = `あなたは理学療法士のカルテ作成支援AIです。以下の音声文字起こしから、SOAP形式のカルテ、計測値、禁忌エクササイズ判定、推奨リスクタグをJSONで抽出してください。
個人名は出力しないでください。
登録済みエクササイズ一覧（該当するものがあれば exerciseId を設定、なければ null）:
${exList}

利用可能なリスクタグ:
${TAG_LIST_PROMPT}

音声文字起こし:
${transcript}`;

  return callGeminiStructured(env, 'karte', memberId, [prompt], aiKarteSchema, () => {
    const t = transcript;
    const contra: AiKarte['contraindications'] = [];
    const tags: AiKarte['suggestedTags'] = [];
    if (t.includes('膝') || t.includes('ひざ')) {
      tags.push({ code: 'knee', reason: '音声メモ内に膝の症状・制限に関する記述あり', confidence: 0.9 });
      contra.push({ name: 'スクワット（深め）', exerciseId: 'ex3', reason: '膝関節への過負荷を回避するため' });
    }
    if (t.includes('腰') || t.includes('円背') || t.includes('骨粗')) {
      tags.push({ code: 'lumbar_kyphosis', reason: '腰部症状または円背傾向の所見あり', confidence: 0.85 });
      contra.push({ name: '体幹ひねり運動', exerciseId: 'ex7', reason: '腰椎への回旋ストレスを回避するため' });
    }
    if (t.includes('血圧') || t.includes('めまい') || t.includes('ふら')) {
      tags.push({ code: 'bp_dizziness', reason: '血圧またはめまい・ふらつきの訴えあり', confidence: 0.85 });
    }
    const nrsMatch = t.match(/NRS[はが：:\s]*([0-9０-９]+)/i);
    const measurements: AiKarte['measurements'] = [];
    if (nrsMatch?.[1]) {
      const val = nrsMatch[1].replace(/[０-９]/g, (ch) => String.fromCharCode(ch.charCodeAt(0) - 0xfee0));
      measurements.push({ item: '疼痛NRS', value: val, side: null });
    }
    return {
      soap: {
        s: t.slice(0, 120) + (t.length > 120 ? '…' : ''),
        o: measurements.length ? `計測値: ${measurements.map((m) => `${m.item} ${m.value}`).join(' / ')}` : 'バイタル安定、指導時疼痛の著明な増悪なし。',
        a: tags.length ? `${tags.map((x) => x.code).join(', ')} に対する配慮が必要。` : '全身状態良好。基本運動の継続が適切。',
        p: '安全な範囲で自主トレを継続し、次回イベント時に再評価する。',
      },
      measurements,
      contraindications: contra,
      suggestedTags: tags,
    };
  });
}

export async function transcribeAudio(
  env: Env,
  audioKey: string,
): Promise<{ transcript: string; mode: 'gemini' | 'mock' }> {
  const audioPart = await loadMediaInlinePart(env, audioKey);
  if (!audioPart) {
    return { transcript: '（音声データが見つかりませんでした）', mode: 'mock' };
  }
  const { data, mode } = await callGeminiStructured(
    env,
    'transcribe',
    null,
    ['この日本語の理学療法士の音声メモを正確に文字起こししてください。', audioPart],
    aiTranscribeSchema,
    () => ({ transcript: '本日は膝の痛みがNRS3程度で落ち着いています。椅子での膝伸ばしを継続します。' }),
  );
  return { transcript: data.transcript, mode };
}

export async function analyzeRiskTags(
  env: Env,
  memberId: string,
  contextText: string,
): Promise<{ data: AiRisk; mode: 'gemini' | 'mock' }> {
  const prompt = `あなたは理学療法士のリスク管理支援AIです。参加者の問診・カルテ・姿勢データから該当するリスクタグを判定してください。
利用可能なリスクタグ:
${TAG_LIST_PROMPT}

参加者データ（匿名）:
${contextText}`;

  return callGeminiStructured(env, 'risk', memberId, [prompt], aiRiskSchema, () => {
    const tags: AiRisk['tags'] = [];
    if (contextText.includes('膝') || contextText.includes('正座')) {
      tags.push({ code: 'knee', reason: '問診・カルテに膝痛の記載あり', confidence: 0.91 });
    }
    if (contextText.includes('腰') || contextText.includes('円背') || contextText.includes('狭窄')) {
      tags.push({ code: 'lumbar_kyphosis', reason: '腰部症状・円背傾向の記載あり', confidence: 0.88 });
    }
    if (contextText.includes('血圧') || contextText.includes('めまい') || /1[5-9]\d/.test(contextText)) {
      tags.push({ code: 'bp_dizziness', reason: '高血圧またはめまいのリスクあり', confidence: 0.89 });
    }
    if (contextText.includes('転倒') || contextText.includes('ふらつき')) {
      tags.push({ code: 'balance', reason: '転倒歴・ふらつきの記載あり', confidence: 0.92 });
    }
    if (contextText.includes('骨粗')) {
      tags.push({ code: 'osteoporosis', reason: '骨粗鬆症の既往あり', confidence: 0.94 });
    }
    return { tags };
  });
}

export async function suggestPrescription(
  env: Env,
  memberId: string,
  contextText: string,
  safeExercises: { id: string; name: string; description: string; defaultReps: number | null; defaultSets: number | null; defaultHoldSec: number | null }[],
): Promise<{ data: AiPrescription; mode: 'gemini' | 'mock' }> {
  const exList = safeExercises.map((e) => `${e.id}: ${e.name}（${e.description}）`).join('\n');
  const prompt = `あなたは理学療法士です。以下の評価要約に基づき、安全なエクササイズ一覧の中から3〜4種目を選んで個別自主トレーニングメニューを提案してください。
必ず一覧にある exerciseId のみを使用してください。

安全なエクササイズ一覧:
${exList}

評価要約:
${contextText}`;

  const { data, mode } = await callGeminiStructured(env, 'prescription', memberId, [prompt], aiPrescriptionSchema, () => {
    const picked = safeExercises.slice(0, 3);
    return {
      title: '個別おすすめ自主トレメニュー',
      rationale: '承認済みのリスクタグに該当する禁忌種目を除外し、安全に継続しやすい座位中心のメニューを選定しました。',
      items: picked.map((e) => ({
        exerciseId: e.id,
        reps: e.defaultReps,
        sets: e.defaultSets,
        holdSec: e.defaultHoldSec,
        frequency: '毎日',
        note: null,
      })),
    };
  });

  // 安全側フィルタ：一覧に存在しない exerciseId は必ず除外
  const allowed = new Set(safeExercises.map((e) => e.id));
  return {
    data: { ...data, items: data.items.filter((it) => allowed.has(it.exerciseId)).slice(0, 6) },
    mode,
  };
}
