// 共通定数（フロント・API 共通の単一情報源）

export const RISK_TAG_CODES = ['knee', 'lumbar_kyphosis', 'bp_dizziness', 'balance', 'shoulder', 'osteoporosis'] as const;
export type RiskTagCode = (typeof RISK_TAG_CODES)[number];

export interface RiskTagDefinition {
  code: RiskTagCode;
  label: string;
  icon: string;
  color: 'amber' | 'orange' | 'rose' | 'violet' | 'sky' | 'teal';
  avoidMoves: string[];
  alternatives: string[];
}

export const RISK_TAGS: readonly RiskTagDefinition[] = [
  {
    code: 'knee',
    label: '膝痛注意',
    icon: '🦵',
    color: 'amber',
    avoidMoves: ['深いスクワット', '正座・しゃがみ込み', 'ジャンプ・踏み込み動作'],
    alternatives: ['椅子に座っての膝伸ばし', '浅いスクワット（膝はつま先より前に出さない）', 'タオルつぶし'],
  },
  {
    code: 'lumbar_kyphosis',
    label: '腰痛・円背傾向',
    icon: '🧍',
    color: 'orange',
    avoidMoves: ['体幹の強い前屈', '勢いをつけた体のひねり', 'うつ伏せでの反らし運動'],
    alternatives: ['座って骨盤の前後傾', '胸を開くストレッチ（壁を使う）', 'あご引き運動'],
  },
  {
    code: 'bp_dizziness',
    label: '高血圧・めまい注意',
    icon: '❤️',
    color: 'rose',
    avoidMoves: ['息を止めて力む動作', '頭を心臓より下げる姿勢', '急な立ち上がり・方向転換'],
    alternatives: ['声を出して数えながら呼吸を続ける', '座位中心のメニュー', '立ち上がりは3秒かけてゆっくり'],
  },
  {
    code: 'balance',
    label: 'バランス低下',
    icon: '⚖️',
    color: 'violet',
    avoidMoves: ['支えなしの片脚立ち', '目を閉じての立位動作', '素早いステップ'],
    alternatives: ['椅子の背や壁に手を添える', '座位でのバリエーション', '足幅を広げて行う'],
  },
  {
    code: 'shoulder',
    label: '肩痛注意',
    icon: '💪',
    color: 'sky',
    avoidMoves: ['痛みの出る高さまでの腕上げ', '反動をつけた腕回し'],
    alternatives: ['痛みのない範囲での腕上げ', 'テーブル上で腕を滑らせる運動'],
  },
  {
    code: 'osteoporosis',
    label: '骨粗鬆症注意',
    icon: '🦴',
    color: 'teal',
    avoidMoves: ['強い前屈・ひねり', '衝撃の加わる動き（ジャンプ）'],
    alternatives: ['背筋を伸ばす運動', '支えありのかかと上げ'],
  },
];

export function findRiskTag(code: string): RiskTagDefinition | undefined {
  return RISK_TAGS.find((t) => t.code === code);
}

export const CHEER_STAMPS = ['clap', 'muscle', 'flower', 'fire'] as const;
export type CheerStamp = (typeof CHEER_STAMPS)[number];
export const CHEER_STAMP_META: Record<CheerStamp, { emoji: string; label: string }> = {
  clap: { emoji: '👏', label: '拍手' },
  muscle: { emoji: '💪', label: 'ナイス' },
  flower: { emoji: '🌸', label: 'すてき' },
  fire: { emoji: '🔥', label: '継続中' },
};

export const CHAT_QUICK_REPLIES = [
  'お疲れさまでした！',
  '今日も頑張りましょう！',
  '楽しかったです',
  'また次回もよろしくお願いします',
] as const;

export const POSTURE_METRICS = ['head_forward', 'shoulder_tilt', 'pelvic_tilt', 'kyphosis', 'knee_alignment'] as const;
export type PostureMetric = (typeof POSTURE_METRICS)[number];
export const POSTURE_METRIC_LABEL: Record<PostureMetric, string> = {
  head_forward: '頭の前方突出',
  shoulder_tilt: '肩の高さの左右差',
  pelvic_tilt: '骨盤の傾き',
  kyphosis: '背中の丸まり（円背）',
  knee_alignment: '膝のアライメント',
};

export const EVENT_TYPE_LABEL = { group: '集団体操', personal: 'パーソナル' } as const;
export const EVENT_STATUS_LABEL = {
  scheduled: '予定',
  ongoing: '実施中',
  completed: '完了',
  cancelled: '中止',
} as const;

/**
 * 開催日時と現在時刻からイベントの状態を自動判定する。
 * cancelled（中止）の場合はそのまま cancelled を返す。
 */
export function computeEventStatus(
  rawStatus: 'scheduled' | 'ongoing' | 'completed' | 'cancelled',
  startAt: string,
  endAt: string,
  nowMs: number = Date.now(),
): 'scheduled' | 'ongoing' | 'completed' | 'cancelled' {
  if (rawStatus === 'cancelled') return 'cancelled';
  const startMs = new Date(startAt).getTime();
  const endMs = new Date(endAt).getTime();
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return rawStatus;
  if (nowMs < startMs) return 'scheduled';
  if (nowMs <= endMs) return 'ongoing';
  return 'completed';
}

/** 10分単位の時刻選択肢（00:00〜23:50） */
export const TIME_OPTIONS_10MIN: readonly string[] = Array.from({ length: 24 * 6 }, (_, i) => {
  const h = Math.floor(i / 6);
  const m = (i % 6) * 10;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
});

/** 任意の HH:MM を最も近い10分単位に丸める */
export function roundTo10Min(hhmm: string): string {
  const [hs, ms] = hhmm.split(':');
  const h = Number(hs);
  const m = Number(ms);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return '10:00';
  const rounded = Math.round(m / 10) * 10;
  const finalH = rounded === 60 ? (h + 1) % 24 : h % 24;
  const finalM = rounded === 60 ? 0 : rounded;
  return `${String(finalH).padStart(2, '0')}:${String(finalM).padStart(2, '0')}`;
}

export const PARTICIPANT_STATUS_LABEL = {
  reserved: '予約済み',
  waitlisted: 'キャンセル待ち',
  cancelled: 'キャンセル',
  attended: '出席',
  absent: '欠席',
} as const;

export const SESSION_COOKIE = 'wl_session';
export const DEVICE_COOKIE = 'wl_device';
export const DEFAULT_GEMINI_MODEL = 'gemini-4-hydrogen';

// ---------- Cheer 統合: 体調・天気 ----------
export const CONDITION_OPTIONS = [
  { value: 5, emoji: '😄', label: '絶好調' },
  { value: 4, emoji: '🙂', label: '良い' },
  { value: 3, emoji: '😐', label: 'ふつう' },
  { value: 2, emoji: '😓', label: '少しつらい' },
  { value: 1, emoji: '🤒', label: 'つらい' },
] as const;

export const WEATHER_OPTIONS = [
  '快晴',
  '晴れ',
  'くもり',
  '雨',
  '雪',
  '低気圧',
  '風が強い',
  '暑い',
  '寒い',
  '湿度が高い',
] as const;

export const CHAT_EMOJI_OPTIONS = [
  '😊',
  '😄',
  '👏',
  '💪',
  '👍',
  '🙏',
  '❤️',
  '🌸',
  '✨',
  '🔥',
  '🎉',
  '☀️',
  '🍀',
  '😆',
  '🥰',
  '🤝',
] as const;

// ---------- VoiceKarte 統合: PT ROM/MMT 参考可動域（日本リハ医学会・日整会基準） ----------
export interface PtRomMmtTemplate {
  key: string;
  joint: string;
  motion: string;
  refRom: number;
}

export const PT_ROM_MMT_TEMPLATES: readonly PtRomMmtTemplate[] = [
  { key: 'shoulder_flex', joint: '肩関節', motion: '屈曲', refRom: 180 },
  { key: 'shoulder_ext', joint: '肩関節', motion: '伸展', refRom: 50 },
  { key: 'shoulder_abd', joint: '肩関節', motion: '外転', refRom: 180 },
  { key: 'shoulder_er', joint: '肩関節', motion: '外旋', refRom: 60 },
  { key: 'shoulder_ir', joint: '肩関節', motion: '内旋', refRom: 80 },
  { key: 'elbow_flex', joint: '肘関節', motion: '屈曲', refRom: 145 },
  { key: 'elbow_ext', joint: '肘関節', motion: '伸展', refRom: 0 },
  { key: 'hip_flex', joint: '股関節', motion: '屈曲', refRom: 125 },
  { key: 'hip_ext', joint: '股関節', motion: '伸展', refRom: 15 },
  { key: 'hip_abd', joint: '股関節', motion: '外転', refRom: 45 },
  { key: 'knee_flex', joint: '膝関節', motion: '屈曲', refRom: 130 },
  { key: 'knee_ext', joint: '膝関節', motion: '伸展', refRom: 0 },
  { key: 'ankle_df', joint: '足関節', motion: '背屈', refRom: 20 },
  { key: 'ankle_pf', joint: '足関節', motion: '底屈', refRom: 45 },
];

// ---------- 姿勢撮影ガイド種別（6方向） ----------
export const POSE_GUIDE_MODES = ['front', 'side', 'back', 'raise_front', 'raise_side', 'raise_back'] as const;
export type PoseGuideMode = (typeof POSE_GUIDE_MODES)[number];
export const POSE_GUIDE_META: Record<PoseGuideMode, { label: string; hint: string }> = {
  front: { label: '正面', hint: '頭・肩・骨盤を中央の線に合わせてください' },
  side: { label: '側面', hint: '耳・肩・骨盤・外くるぶしを縦線に合わせてください' },
  back: { label: '背面', hint: '背骨と肩甲骨の左右差が分かるように立ってください' },
  raise_front: { label: '両上肢挙上・正面', hint: '両腕をまっすぐ上にあげて正面から撮影してください' },
  raise_side: { label: '両上肢挙上・側面', hint: '両腕をまっすぐ上にあげて側面から撮影してください' },
  raise_back: { label: '両上肢挙上・背面', hint: '両腕をまっすぐ上にあげて背面から撮影してください' },
};

// ---------- 美尻体操 30日チェック表（イベントの6種目と統一） ----------
export const CHECK_SHEET_ITEM_IDS = ['mermaid', 'pelvis', 'marching', 'tiptoe', 'airplane', 'twist'] as const;
export type CheckSheetItemId = (typeof CHECK_SHEET_ITEM_IDS)[number];

export const CHECK_SHEET_EXERCISES: readonly { id: CheckSheetItemId; num: number; label: string }[] = [
  { id: 'mermaid', num: 1, label: 'マーメイド伸び' },
  { id: 'pelvis', num: 2, label: '骨盤ゆらゆら' },
  { id: 'marching', num: 3, label: '座って足踏み・股上げ' },
  { id: 'tiptoe', num: 4, label: 'つま先3秒キープ' },
  { id: 'airplane', num: 5, label: '飛行機ポーズ' },
  { id: 'twist', num: 6, label: '踏み込みツイスト' },
];

export const CHECK_SHEET_MILESTONES: Record<number, string> = {
  4: '3日坊主卒業！',
  7: '1週間達成！',
  14: '少し軽くなってくる！',
  21: 'もう立派な習慣！',
  25: 'あともう少し！',
  30: '30日達成！おめでとう！',
};

// ---------- 愛媛県 PSPO 主要トレーニングマシン一覧 ----------
export interface MachineDefinition {
  id: string;
  name: string;
  category: '上半身' | '下半身' | '体幹';
  targetMuscle: string;
  imageUrl: string;
}

export const PSPO_MACHINES: readonly MachineDefinition[] = [
  { id: 'chest_press', name: 'チェストプレス', category: '上半身', targetMuscle: '大胸筋・三角筋・上腕三頭筋', imageUrl: '/machines/chest_press.jpg' },
  { id: 'pec_fly', name: 'ペックフライ / リアデルト', category: '上半身', targetMuscle: '大胸筋・三角筋後部', imageUrl: '/machines/pec_fly.jpg' },
  { id: 'lat_pulldown', name: 'ラットプルダウン', category: '上半身', targetMuscle: '広背筋・上腕二頭筋', imageUrl: '/machines/lat_pulldown.jpg' },
  { id: 'seated_row', name: 'シーテッドロウ', category: '上半身', targetMuscle: '広背筋・僧帽筋・菱形筋', imageUrl: '/machines/seated_row.jpg' },
  { id: 'shoulder_press', name: 'ショルダープレス', category: '上半身', targetMuscle: '三角筋・上腕三頭筋', imageUrl: '/machines/shoulder_press.jpg' },
  { id: 'leg_press', name: 'レッグプレス', category: '下半身', targetMuscle: '大腿四頭筋・大臀筋・ハムストリングス', imageUrl: '/machines/leg_press.jpg' },
  { id: 'leg_extension', name: 'レッグエクステンション', category: '下半身', targetMuscle: '大腿四頭筋', imageUrl: '/machines/leg_extension.jpg' },
  { id: 'leg_curl', name: 'レッグカール', category: '下半身', targetMuscle: 'ハムストリングス', imageUrl: '/machines/leg_curl.jpg' },
  { id: 'hip_abduction', name: 'ヒップアブダクション（外転）', category: '下半身', targetMuscle: '中臀筋・大腿筋膜張筋', imageUrl: '/machines/hip_abduction.png' },
  { id: 'hip_adduction', name: 'ヒップアダクション（内転）', category: '下半身', targetMuscle: '内転筋群', imageUrl: '/machines/hip_abduction.png' },
  { id: 'abdominal', name: 'アブドミナルクランチ', category: '体幹', targetMuscle: '腹直筋', imageUrl: '/machines/abdominal.jpg' },
  { id: 'rotary_torso', name: 'ロータリートーソ', category: '体幹', targetMuscle: '内・外腹斜筋', imageUrl: '/machines/rotary_torso.jpg' },
  { id: 'lower_back', name: 'ローワーバック（背筋）', category: '体幹', targetMuscle: '脊柱起立筋・腰背部', imageUrl: '/machines/lower_back.jpg' },
  { id: 'smith_machine', name: 'スミスマシン', category: '下半身', targetMuscle: '大腿四頭筋・殿筋・体幹', imageUrl: '/machines/smith_machine.jpg' },
];

// ---------- 料金・領収書デフォルト設定 ----------
export const DEFAULT_APP_SETTINGS = {
  personalHourlyRate: 6000,
  issuerPostalCode: '790-0931',
  issuerAddress: '愛媛県松山市西石井1-9-27 グランジュール505号',
  issuerName: '大塚和宏',
} as const;

/** 開始〜終了ISO日時（またはHH:MM差分）から所要分数を算出 */
export function computeDurationMinutes(startAt: string, endAt: string): number {
  const s = new Date(startAt).getTime();
  const e = new Date(endAt).getTime();
  if (Number.isNaN(s) || Number.isNaN(e) || e <= s) return 0;
  return Math.round((e - s) / 60_000);
}

/** パーソナル時間単価（円/時間）× 所要時間から料金（円・整数）を算出 */
export function calculatePersonalFee(startAt: string, endAt: string, hourlyRate: number): number {
  const mins = computeDurationMinutes(startAt, endAt);
  if (mins <= 0 || hourlyRate <= 0) return 0;
  return Math.round((mins / 60) * hourlyRate);
}

/** 金額（円）のカンマ区切り表示 */
export function formatYen(amount: number): string {
  return `¥${Math.max(0, Math.round(amount)).toLocaleString('ja-JP')}`;
}

