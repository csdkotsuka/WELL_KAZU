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
