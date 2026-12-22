// API入力・AI出力の Zod スキーマ（単一の情報源）
import { z } from 'zod';
import { CHEER_STAMPS, RISK_TAG_CODES } from './constants';

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'YYYY-MM-DD 形式で入力してください');

// ---------- 認証 ----------
export const therapistLoginSchema = z.object({
  loginId: z.string().min(1),
  password: z.string().min(1),
});

export const qrRegisterSchema = z.object({
  eventToken: z.string().min(8),
  name: z.string().trim().min(1, 'お名前を入力してください').max(40),
  nickname: z.string().trim().max(20).optional(),
  birthDate: z.union([isoDate, z.literal(''), z.null()]).optional(),
});

export const qrCheckinExistingSchema = z.object({
  eventToken: z.string().min(8),
  memberId: z.string().min(1),
});

export const qrLinkSchema = z.object({ inviteCode: z.string().min(6) });

export const relinkSchema = z.object({
  memberCode: z
    .string()
    .trim()
    .transform((v) => v.toUpperCase().replace(/^WL-?/, 'WL-'))
    .pipe(z.string().regex(/^WL-\d{4}$/, '会員IDは WL-1234 の形式です')),
  birthDate: z.string().optional(),
});

export const quickLoginSchema = z.object({
  memberId: z.string().min(1),
});

export const emailRegisterSchema = z.object({
  email: z.string().trim().email('正しいメールアドレス形式で入力してください').max(120),
  password: z.string().min(8, 'パスワードは8文字以上で入力してください').max(128),
  name: z.string().trim().min(1, 'お名前を入力してください').max(40),
  nickname: z.string().trim().max(20).optional(),
});

export const emailLoginSchema = z.object({
  email: z.string().trim().email('正しいメールアドレス形式で入力してください').max(120),
  password: z.string().min(1, 'パスワードを入力してください').max(128),
});

export const forgotPasswordSchema = z.object({
  email: z.string().trim().email('正しいメールアドレス形式で入力してください').max(120),
});

export const resetPasswordSchema = z.object({
  token: z.string().min(16, 'リセットリンクが無効です'),
  password: z.string().min(8, 'パスワードは8文字以上で入力してください').max(128),
});

export const sendNotificationSchema = z.object({
  memberIds: z.array(z.string().min(1)).min(1, '送信先を1人以上選んでください').max(200),
  channels: z.array(z.enum(['email', 'line'])).min(1, '送信方法を1つ以上選んでください'),
  subject: z.string().trim().max(120).optional(),
  message: z.string().trim().min(1, 'メッセージを入力してください').max(2000),
});

export const updateMeSchema = z.object({
  name: z.string().trim().min(1, 'お名前を入力してください').max(40).optional(),
  nickname: z.string().trim().max(20).optional(),
  email: z
    .union([
      z.string().trim().email('正しいメールアドレス形式で入力してください').max(120),
      z.literal(''),
      z.null(),
    ])
    .optional(),
  fontScale: z.enum(['normal', 'large', 'xlarge']).optional(),
  notifyEmail: z.boolean().optional(),
  notifyLine: z.boolean().optional(),
});

export const selfKarteUpdateSchema = z.object({
  birthDate: z.union([isoDate, z.literal(''), z.null()]).optional(),
  gender: z.string().trim().max(10).nullable().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  emergencyContact: z.string().trim().max(60).nullable().optional(),
  medicalHistory: z.array(z.string().trim().min(1).max(40)).max(20),
  painAreas: z.array(z.string().trim().min(1).max(40)).max(20),
  symptoms: z.string().trim().max(500).nullable().optional(),
  bpSystolic: z.number().int().min(40).max(300).nullable().optional(),
  bpDiastolic: z.number().int().min(20).max(200).nullable().optional(),
  fallHistory: z.number().int().min(0).max(100).nullable().optional(),
});

// ---------- イベント ----------
export const eventInputSchema = z.object({
  type: z.enum(['group', 'personal']),
  title: z.string().trim().min(1).max(80),
  description: z.string().max(2000).optional(),
  venue: z.string().max(120).optional(),
  venueAddress: z.string().max(200).optional(),
  startAt: z.string().min(1),
  endAt: z.string().min(1),
  capacity: z.number().int().min(1).max(500),
  fee: z.number().int().min(0).max(1_000_000).optional(),
  memberId: z.string().min(1).optional(),
  status: z.enum(['scheduled', 'ongoing', 'completed', 'cancelled']).optional(),
});

export const appSettingsUpdateSchema = z.object({
  personalHourlyRate: z.number().int().min(0).max(500_000),
  issuerPostalCode: z.string().trim().min(1).max(20).optional(),
  issuerAddress: z.string().trim().min(1).max(200).optional(),
  issuerName: z.string().trim().min(1).max(80).optional(),
});

export const issueReceiptSchema = z.object({
  memberId: z.string().min(1),
});

export const participantUpdateSchema = z.object({
  status: z.enum(['reserved', 'waitlisted', 'cancelled', 'attended', 'absent']),
});

export const addParticipantSchema = z.object({
  memberId: z.string().min(1),
  attended: z.boolean().optional(),
});

export const reviewMenuSchema = z.object({
  title: z.string().trim().min(1).max(80),
  items: z
    .array(
      z.object({
        exerciseId: z.string().min(1),
        reps: z.number().int().min(0).max(200).nullable(),
        sets: z.number().int().min(0).max(20).nullable(),
        holdSec: z.number().int().min(0).max(600).nullable(),
        frequency: z.string().max(40).nullable(),
        note: z.string().max(200).nullable(),
      }),
    )
    .min(1),
});

// ---------- 顧客 ----------
export const memberInputSchema = z.object({
  name: z.string().trim().min(1).max(40),
  nameKana: z.string().max(40).optional(),
  nickname: z.string().max(20).optional(),
  birthDate: z.union([isoDate, z.literal(''), z.null()]).optional(),
  gender: z.string().max(10).optional(),
  phone: z.string().max(20).optional(),
  notes: z.string().max(2000).optional(),
});

export const memberUpdateSchema = z.object({
  name: z.string().trim().min(1, 'お名前を入力してください').max(40).optional(),
  nameKana: z.string().trim().max(40).nullable().optional(),
  nickname: z.string().trim().max(20).nullable().optional(),
  birthDate: z.union([isoDate, z.literal(''), z.null()]).optional(),
  gender: z.string().trim().max(10).nullable().optional(),
  phone: z.string().trim().max(20).nullable().optional(),
  notes: z.string().trim().max(2000).nullable().optional(),
});

export const intakeInputSchema = z.object({
  medicalHistory: z.array(z.string().max(40)).max(30),
  painAreas: z.array(z.object({ area: z.string().max(30), nrs: z.number().int().min(0).max(10) })).max(20),
  symptoms: z.string().max(2000).optional(),
  bpSystolic: z.number().int().min(50).max(260).nullable(),
  bpDiastolic: z.number().int().min(30).max(160).nullable(),
  fallHistory: z.number().int().min(0).max(50).nullable(),
});

export const riskTagManualSchema = z.object({
  tagCode: z.enum(RISK_TAG_CODES),
  reason: z.string().max(300).optional(),
});

export const riskTagReviewSchema = z.object({ status: z.enum(['approved', 'rejected']) });

// ---------- 姿勢（6方向） ----------
export const postureInputSchema = z.object({
  eventId: z.string().nullable(),
  phase: z.enum(['before', 'after', 'single']),
  frontImageKey: z.string().nullable(),
  sideImageKey: z.string().nullable(),
  backImageKey: z.string().nullable().optional(),
  raiseFrontImageKey: z.string().nullable().optional(),
  raiseSideImageKey: z.string().nullable().optional(),
  raiseBackImageKey: z.string().nullable().optional(),
});

export const postureReportInputSchema = z.object({
  beforeId: z.string().min(1),
  afterId: z.string().min(1),
});

// ---------- カルテ ----------
export const karteStructureSchema = z.object({
  memberId: z.string().min(1),
  transcript: z.string().trim().min(1, '音声メモが空です').max(20000),
});

export const karteSaveSchema = z.object({
  eventId: z.string().nullable(),
  transcript: z.string().max(20000),
  audioKey: z.string().nullable(),
  soap: z.object({ s: z.string(), o: z.string(), a: z.string(), p: z.string() }),
  measurements: z.array(z.object({ item: z.string(), value: z.string(), side: z.string().nullable() })),
  contraindications: z.array(z.object({ name: z.string(), exerciseId: z.string().nullable(), reason: z.string() })),
  aiGenerated: z.boolean(),
  approvedTags: z.array(z.enum(RISK_TAG_CODES)),
});

// ---------- 自主トレ ----------
export const prescriptionItemInputSchema = z.object({
  exerciseId: z.string().min(1),
  reps: z.number().int().min(0).max(200).nullable(),
  sets: z.number().int().min(0).max(20).nullable(),
  holdSec: z.number().int().min(0).max(600).nullable(),
  frequency: z.string().max(40).nullable(),
  note: z.string().max(200).nullable(),
});

export const prescriptionInputSchema = z.object({
  title: z.string().trim().min(1).max(80),
  note: z.string().max(1000).optional(),
  source: z.enum(['manual', 'ai']),
  items: z.array(prescriptionItemInputSchema).min(1).max(12),
});

export const exerciseInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  description: z.string().max(500),
  steps: z.array(z.string().max(200)).max(10),
  cautions: z.string().max(300),
  videoUrl: z.string().url().nullable(),
  posture: z.enum(['standing', 'sitting', 'lying']),
  contraindicatedTags: z.array(z.enum(RISK_TAG_CODES)),
  alternativeExerciseId: z.string().nullable(),
  defaultReps: z.number().int().nullable(),
  defaultSets: z.number().int().nullable(),
  defaultHoldSec: z.number().int().nullable(),
});

export const exerciseLogInputSchema = z.object({
  completedItemIds: z.array(z.string()).max(20),
  painNrs: z.number().int().min(0).max(10).nullable(),
  comment: z.string().max(300).nullable(),
});

export const cheerInputSchema = z.object({ stamp: z.enum(CHEER_STAMPS) });

export const chatMessageInputSchema = z.object({
  message: z.string().trim().min(1, 'メッセージを入力してください').max(400, '400文字以内で入力してください'),
});

export const feedCommentInputSchema = z.object({
  message: z.string().trim().min(1, 'メッセージを入力してください').max(200, '200文字以内で入力してください'),
});

export const personalIntakeSchema = z.object({
  name: z.string().trim().max(40),
  nameKana: z.string().trim().max(40),
  age: z.string().trim().max(10),
  contact: z.string().trim().max(80),
  emergencyContact: z.string().trim().max(100),
  concerns: z.array(z.string().max(40)).max(15),
  concernsOther: z.string().trim().max(200),
  goal: z.string().trim().max(400),
  painSide: z.enum(['右', '左', '両方', '']),
  painLocation: z.string().trim().max(100),
  painSince: z.enum(['最近', '数ヶ月前', '1年以上前', '']),
  painTriggers: z.array(z.string().max(40)).max(15),
  painLevel: z.number().int().min(0).max(10).nullable(),
  mobility: z.string().trim().max(60),
  exerciseFreq: z.string().trim().max(40),
  exerciseContent: z.string().trim().max(200),
  dailyActivity: z.string().trim().max(60),
  currentHospital: z.enum(['なし', 'あり', '']),
  currentHospitalDetail: z.string().trim().max(200),
  doctorRestriction: z.enum(['なし', 'あり', '']),
  doctorRestrictionDetail: z.string().trim().max(200),
  medicalHistory: z.array(z.string().max(40)).max(20),
  medicalHistoryOther: z.string().trim().max(200),
  recentSymptoms: z.array(z.string().max(40)).max(15),
  agreed: z.boolean(),
});

// ---------- Gemini 出力スキーマ ----------
const riskTagSuggestion = z.object({
  code: z.enum(RISK_TAG_CODES),
  reason: z.string(),
  confidence: z.number().min(0).max(1),
});

const metricScores = z.object({
  head_forward: z.number().min(0).max(10),
  shoulder_tilt: z.number().min(0).max(10),
  pelvic_tilt: z.number().min(0).max(10),
  kyphosis: z.number().min(0).max(10),
  knee_alignment: z.number().min(0).max(10),
});

export const aiPostureSchema = z.object({
  scores: metricScores.describe('各指標の偏位スコア。0=理想的、10=著しい偏位'),
  findings: z.array(z.string()).describe('セラピスト向けの所見一覧（日本語・簡潔に）'),
  riskTags: z.array(riskTagSuggestion),
  summaryMember: z.string().describe('本人向け・専門用語を避けた平易で前向きな概要（3〜5文）').optional(),
  ptDetail: z.string().describe('PT向け詳細分析：衣服着用で断定不可の前提を明記しつつ、運動連鎖・筋バランス推測・代償動作の可能性を具体的に詳述').optional(),
  suspectedTightMuscles: z.array(z.string()).describe('短縮・過緊張が疑われる筋群').optional(),
  suspectedWeakMuscles: z.array(z.string()).describe('筋力低下・抑制が疑われる筋群').optional(),
  recommendedChecks: z.array(z.string()).describe('PTが確認すべき理学的検査・触診・ROM/MMT').optional(),
  recommendedExercises: z.array(z.string()).describe('推奨する介入・エクササイズの方向性').optional(),
});
export type AiPosture = z.infer<typeof aiPostureSchema>;

export const ptEvalInputSchema = z.object({
  eventId: z.string().nullable().optional(),
  evalDate: isoDate,
  note: z.string().trim().min(1, '評価内容を入力してください').max(5000),
});

export const machineLoadUpsertSchema = z.object({
  machineId: z.string().trim().min(1).max(60),
  logDate: isoDate,
  loadValue: z.string().trim().max(20),
});

export const aiCompareSchema = z.object({
  commentMember: z.string().describe('参加者向け。専門用語を避けた、やさしく前向きな日本語で3〜4文'),
  commentTherapist: z.string().describe('セラピスト向けの専門的所見'),
  improvements: z.array(z.string()),
  metricsDiff: z.object({
    head_forward: z.number(),
    shoulder_tilt: z.number(),
    pelvic_tilt: z.number(),
    kyphosis: z.number(),
    knee_alignment: z.number(),
  }).describe('After - Before のスコア差。マイナスは改善'),
});
export type AiCompare = z.infer<typeof aiCompareSchema>;

export const aiKarteSchema = z.object({
  soap: z.object({ s: z.string(), o: z.string(), a: z.string(), p: z.string() }),
  measurements: z.array(z.object({ item: z.string(), value: z.string(), side: z.string().nullable() })),
  contraindications: z.array(z.object({ name: z.string(), exerciseId: z.string().nullable(), reason: z.string() })),
  suggestedTags: z.array(riskTagSuggestion),
});
export type AiKarte = z.infer<typeof aiKarteSchema>;

export const aiRiskSchema = z.object({ tags: z.array(riskTagSuggestion) });
export type AiRisk = z.infer<typeof aiRiskSchema>;

export const aiPrescriptionSchema = z.object({
  title: z.string(),
  rationale: z.string(),
  items: z.array(prescriptionItemInputSchema),
});
export type AiPrescription = z.infer<typeof aiPrescriptionSchema>;

export const aiTranscribeSchema = z.object({ transcript: z.string() });

// ---------- Cheer 統合: 日次コンディション・定期評価 ----------
export const dailyConditionInputSchema = z.object({
  condition: z.number().int().min(1).max(5).nullable(),
  weather: z.string().max(20).nullable(),
  fatigue: z.number().int().min(0).max(10).nullable(),
  painNrs: z.number().int().min(0).max(10).nullable(),
  steps: z.number().int().min(0).max(100000).nullable(),
  memo: z.string().max(300).nullable(),
});

export const periodicEvalInputSchema = z.object({
  evalDate: isoDate,
  cs30: z.number().int().min(0).max(100).nullable(),
  gripR: z.number().min(0).max(120).nullable(),
  gripL: z.number().min(0).max(120).nullable(),
  oneLegR: z.number().min(0).max(300).nullable(),
  oneLegL: z.number().min(0).max(300).nullable(),
  tug: z.number().min(0).max(120).nullable(),
  ringTest: z.enum(['Y', 'N']).nullable().optional().default(null),
  advice: z.string().max(1000).nullable(),
  nextGoal: z.string().max(500).nullable(),
});

// ---------- 美尻体操 30日チェック表（種目はDB exercisesテーブルを単一情報源として検証） ----------
export const checkSheetDayInputSchema = z.object({
  checkedDate: isoDate.nullable().optional(),
  items: z.array(z.string().trim().min(1).max(60)).max(30),
});

export const checkSheetGoalInputSchema = z.object({
  goalText: z.string().max(200),
});
