import { GoogleGenAI, Modality, ThinkingLevel } from '@google/genai';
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
    `あなたは経験豊富な理学療法士（運動器・姿勢評価専門）の分析アシスタントです。
提供された最大6方向の写真（安静立位の正面・側面・背面、両上肢挙上の正面・側面・背面）と問診内容をもとに、臨床現場でそのまま仮説検証に使えるレベルの詳細な姿勢分析をJSONで返してください。

【重要な前提・トーン】
- 被験者は衣服を着用しているため骨格ランドマークは断定できません。「〜の可能性がある」「〜が示唆される」といった臨床仮説のトーンで、見えにくい部位は「触診・ランドマーク確認推奨」と明記してください。
- 見ただけで分かる浅い感想（「少し前かがみ」等）にとどまらず、**上肢・胸郭・脊柱・骨盤・下肢の運動連鎖（キネティックチェーン）**、**安静時 vs 両上肢挙上時の代償動作（腰椎過伸展・肩甲骨上方回旋制限・体幹側屈/回旋・顎の突き出し等）**、**短縮が疑われる筋群 vs 抑制・筋力低下が疑われる筋群**、**問診の主訴・痛みとの関連仮説**まで踏み込んで記述してください。
- 個人名は絶対に出力しないでください。

【各出力フィールドの指示】
1. scores: 5指標（0=理想的 〜 10=著しい偏位）
2. findings: PT向けの具体的観察所見（5〜8項目。安静時と挙上時の左右差・代償を含める）
3. ptDetail: PT向け詳細臨床考察（400〜800文字程度。衣服着用の限界に触れつつ、運動連鎖・主訴との関連仮説・優先的に介入すべきポイント）
4. suspectedTightMuscles: 短縮・過緊張が疑われる具体的な筋群（例: 小胸筋・上部僧帽筋・胸鎖乳突筋・腸腰筋・ハムストリングス 等）
5. suspectedWeakMuscles: 筋力低下・機能低下が疑われる具体的な筋群（例: 下部僧帽筋・前鋸筋・深層頚部屈筋・中殿筋・大殿筋・腹横筋 等）
6. recommendedChecks: PTが実地で確認すべき理学的検査・触診・ROM/MMT・整形外科テスト（例: 胸椎伸展可動性、肩甲上腕リズム、Thomasテスト、SLR 等）
7. recommendedExercises: 推奨する介入・運動の方向性（安全配慮を含む）
8. summaryMember: ご本人向けの概要（3〜5文）。専門用語や不安をあおる表現（「異常」「悪い」等）を避け、やさしい日本語で「現在の特徴」「意識すると良いポイント」「これからの変化への期待」を前向きに伝える。
9. riskTags: 下記コードから該当するものを選択。
${TAG_LIST_PROMPT}

問診内容: ${intakeSummary || '特記なし'}`,
  ];

  const entries: Array<[string, string | null | undefined]> = [
    ['【安静立位・正面】', images.frontKey],
    ['【安静立位・側面】', images.sideKey],
    ['【安静立位・背面】', images.backKey],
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
    if (hasKnee) riskTags.push({ code: 'knee', reason: '問診に膝痛の記載および立位アライメントの軽度内反傾向の可能性', confidence: 0.86 });
    if (hasLumbar) riskTags.push({ code: 'lumbar_kyphosis', reason: '胸椎後弯・頭部前方突出に伴う腰椎・骨盤帯へのストレス増加の可能性', confidence: 0.82 });
    if (hasShoulder) riskTags.push({ code: 'shoulder', reason: '両上肢挙上時の肩甲胸郭関節の可動性制限・代償動作の可能性', confidence: 0.78 });
    if (riskTags.length === 0) riskTags.push({ code: 'balance', reason: '立位での前後・左右の重心偏位リスクの可能性', confidence: 0.65 });
    return {
      scores: {
        head_forward: hasLumbar ? 6 : 4,
        shoulder_tilt: hasShoulder ? 5 : 3,
        pelvic_tilt: 4,
        kyphosis: hasLumbar ? 7 : 4,
        knee_alignment: hasKnee ? 6 : 3,
      },
      findings: [
        '【衣服着用による参考所見】安静立位側面で耳垂が肩峰より前方に位置している可能性があり、頚椎下部屈曲・上部伸展（上位交差症候群様）のパターンが示唆されます。',
        hasLumbar
          ? '胸椎後弯傾向に伴い、肩甲骨が外転・前傾（巻き肩）方向に偏位している可能性があります。'
          : '安静時の肩甲帯の左右高差は軽度ですが、衣類のたるみを除いた骨指標（肩峰・肩甲棘）の触診確認を推奨します。',
        hasShoulder
          ? '両上肢挙上時に胸椎伸展が不足し、腰椎前弯や肩すくめ（上部僧帽筋優位）で代償している可能性があります。'
          : '両上肢挙上時の肩甲骨上方回旋・左右対称性の確認を推奨します。',
        hasKnee
          ? '下肢アライメントは問診の膝症状と関連し、股関節外旋・中殿筋機能低下に伴う荷重線の偏位が疑われます。'
          : '足部アーチおよび立位荷重の左右差は、靴・衣服を外した状態での再確認が望ましいです。',
      ],
      ptDetail: `※現在はデモモード（または衣服着用のためランドマーク断定不可）による仮説ベースの参考分析です。\n\n静止立位と両上肢挙上の比較から、${hasLumbar ? '胸椎の伸展可動性低下および頭部前方突出を起点とした上位交差パターン' : '軽度の体幹・骨盤帯アライメントの左右差'}が主たる候補として考えられます。${hasShoulder ? '特に両上肢挙上時は、小胸筋・広背筋のタイトネスや前鋸筋・下部僧帽筋の筋出力低下があると、腰椎の過伸展や肩峰下インピンジメントを助長する代償が起こりやすい点に注意が必要です。' : ''}${hasKnee ? '下肢においては股関節周囲筋（中殿筋・大殿筋）の働きと骨盤傾斜が膝関節の内外反ストレスへ連鎖している可能性があります。' : ''}\n\n次回評価時は、胸椎伸展・肩甲骨可動性・股関節伸展ROMの左右差を触診とあわせて検証し、疼痛誘発の有無を確認してから負荷設定を行ってください。`,
      suspectedTightMuscles: [
        '小胸筋・大胸筋（鎖骨部）',
        '上部僧帽筋・肩甲挙筋',
        '胸鎖乳突筋・後頭下筋群',
        ...(hasLumbar ? ['腸腰筋', '広背筋'] : []),
        ...(hasKnee ? ['大腿筋膜張筋・腸脛靭帯', 'ハムストリングス'] : []),
      ],
      suspectedWeakMuscles: [
        '深層頚部屈筋群',
        '下部僧帽筋・中部僧帽筋',
        '前鋸筋',
        '腹横筋・多裂筋',
        ...(hasKnee ? ['中殿筋・大殿筋', '内側広筋'] : []),
      ],
      recommendedChecks: [
        '肩峰・上前腸骨棘（ASIS）・上後腸骨棘（PSIS）の触診による左右差確認',
        '胸椎伸展可動性・両上肢挙上時の肩甲上腕リズムと腰椎代償の観察',
        '肩関節屈曲・外転ROM（自動／他動）およびMMT',
        ...(hasKnee ? ['片脚立位時の骨盤水平維持（Trendelenburg徴候）・スクワット時の膝向き確認'] : []),
        ...(hasLumbar ? ['Thomasテスト（腸腰筋短縮）・SLRテスト'] : []),
      ],
      recommendedExercises: [
        '胸郭を開く呼吸・胸椎伸展モビリティエクササイズ（壁や椅子を使用）',
        '肩甲骨の下制・内転を伴うロウイング／ウォールスライド（低負荷から）',
        'あご引き（チンイン）による深層頚部屈筋の活性化',
        ...(hasKnee ? ['座位または立位支持ありでの中殿筋・大殿筋トレーニング（膝が内側に入らない範囲）'] : []),
      ],
      summaryMember:
        'お写真から拝見すると、普段の姿勢では少し頭や肩が前に出やすい傾向があるかもしれません。お洋服の上からの確認なのであくまで目安ですが、胸まわりをやさしく開いて呼吸しやすくしたり、背すじを無理なく伸ばす動きを取り入れることで、腕の上がりやすさや体の軽さが変わってきやすいタイプです。先生と一緒に、ご自身のペースで気持ちよく動かしていきましょう！',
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

// ---------- Gemini Live API: リアルタイム文字起こし用短命トークン ----------
export const LIVE_TRANSCRIBE_MODEL = 'gemini-transcribe-live-1';
const LIVE_CONSTRAINED_WS_URL =
  'wss://generativelanguage.googleapis.com/ws/google.ai.generativelanguage.v1beta.GenerativeService.BidiGenerateContentConstrained';

export async function createLiveTranscribeToken(env: Env): Promise<{
  token: string;
  model: string;
  wsUrl: string;
}> {
  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY が未設定のため、Gemini Live API を利用できません。');
  }
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: { apiVersion: 'v1beta' },
  });
  const now = Date.now();
  const tokenRes = await ai.authTokens.create({
    config: {
      uses: 1,
      newSessionExpireTime: new Date(now + 2 * 60_000).toISOString(),
      expireTime: new Date(now + 30 * 60_000).toISOString(),
      liveConnectConstraints: {
        model: LIVE_TRANSCRIBE_MODEL,
        config: {
          responseModalities: [Modality.TEXT],
          inputAudioTranscription: {
            languageCodes: ['ja-JP'],
          },
        },
      },
    },
  });
  if (!tokenRes.name) {
    throw new Error('Gemini Live API の短命トークン発行に失敗しました。');
  }
  return {
    token: tokenRes.name,
    model: LIVE_TRANSCRIBE_MODEL,
    wsUrl: LIVE_CONSTRAINED_WS_URL,
  };
}

