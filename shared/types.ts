// API レスポンス型（フロント・API 共通）
import type { CheerStamp, PostureMetric, RiskTagCode } from './constants';
import type { AiPosture } from './schemas';

export type Role = 'therapist' | 'member';
export type FontScale = 'normal' | 'large' | 'xlarge';
export type EventType = 'group' | 'personal';
export type EventStatus = 'scheduled' | 'ongoing' | 'completed' | 'cancelled';
export type ParticipantStatus = 'reserved' | 'waitlisted' | 'cancelled' | 'attended' | 'absent';

export interface ApiError {
  error: { code: string; message: string };
}

export type AuthProvider = 'line' | 'google' | 'email';

export interface Me {
  id: string;
  role: Role;
  name: string;
  nickname: string | null;
  memberCode: string | null;
  email: string | null;
  fontScale: FontScale;
  hasPersonal: boolean;
  unreadCommunityCount: number;
  authProviders: AuthProvider[];
  notifyEmail: boolean;
  notifyLine: boolean;
}

export interface AuthProvidersStatus {
  line: boolean;
  google: boolean;
  lineOfficialUrl: string | null;
  mailConfigured: boolean;
}

export interface MemberSelfKarte {
  birthDate: string | null;
  gender: string | null;
  phone: string | null;
  emergencyContact: string | null;
  medicalHistory: string[];
  painAreas: string[];
  symptoms: string | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  fallHistory: number | null;
  updatedAt: string | null;
}

export interface PersonalIntakeData {
  // ① 基本情報
  name: string;
  nameKana: string;
  age: string;
  contact: string;
  emergencyContact: string;
  // ② 今日いちばん気になっていること・目標
  concerns: string[];
  concernsOther: string;
  goal: string;
  // ③ 痛みや違和感
  painSide: '右' | '左' | '両方' | '';
  painLocation: string;
  painSince: '最近' | '数ヶ月前' | '1年以上前' | '';
  painTriggers: string[];
  painLevel: number | null;
  // ④ 普段の歩き方・生活習慣
  mobility: string;
  exerciseFreq: string;
  exerciseContent: string;
  dailyActivity: string;
  // ⑤ 安全のための健康チェック
  currentHospital: 'なし' | 'あり' | '';
  currentHospitalDetail: string;
  doctorRestriction: 'なし' | 'あり' | '';
  doctorRestrictionDetail: string;
  medicalHistory: string[];
  medicalHistoryOther: string;
  recentSymptoms: string[];
  // 同意
  agreed: boolean;
  agreedAt: string | null;
}

export interface QrEventInfo {
  event: { id: string; title: string; startAt: string; venue: string | null };
  linkedMember: Me | null;
  participantStatus: ParticipantStatus | null;
}

export interface QrInviteInfo {
  memberName: string;
  memberCode: string;
}

export interface MemberRiskTag {
  id: string;
  code: RiskTagCode;
  source: 'ai' | 'manual';
  reason: string | null;
  confidence: number | null;
  status: 'suggested' | 'approved' | 'rejected';
  createdAt: string;
}

export interface EventSummary {
  id: string;
  type: EventType;
  title: string;
  description: string | null;
  venue: string | null;
  venueAddress: string | null;
  startAt: string;
  endAt: string;
  capacity: number;
  fee: number;
  status: EventStatus;
  reservedCount: number;
  attendedCount: number;
  myStatus: ParticipantStatus | null;
  primaryMemberId: string | null;
  primaryMemberName: string | null;
  hasFlyer: boolean;
}

export interface EventDetail extends EventSummary {
  checkinToken: string | null;
  reviewPrescription: PrescriptionDetail | null;
}

export interface AppSettings {
  personalHourlyRate: number;
  issuerPostalCode: string;
  issuerAddress: string;
  issuerName: string;
}

export interface ReceiptData {
  receiptNumber: string | null;
  eventId: string;
  eventType: EventType;
  eventTitle: string;
  eventStartAt: string;
  eventEndAt: string;
  durationMinutes: number;
  venue: string | null;
  memberId: string;
  recipientName: string;
  amount: number;
  hourlyRate: number | null;
  description: string;
  issuedAt: string;
  issuerPostalCode: string;
  issuerAddress: string;
  issuerName: string;
  participantStatus: ParticipantStatus;
  canDownload: boolean;
}

export interface Participant {
  memberId: string;
  name: string;
  nickname: string | null;
  memberCode: string | null;
  age: number | null;
  status: ParticipantStatus;
  checkedInAt: string | null;
  checkinMethod: 'qr' | 'manual' | null;
  tags: RiskTagCode[];
  activePrescriptionId: string | null;
  activePrescriptionTitle: string | null;
  checklistDoneDays7: number;
  checklistLastDate: string | null;
  checklistLatestPain: number | null;
}

export interface RiskGroup {
  code: RiskTagCode | 'none';
  members: { memberId: string; name: string; status: ParticipantStatus }[];
  conflicts: { exerciseId: string; exerciseName: string; alternativeName: string | null }[];
}

export interface BroadcastPreviewItem {
  memberId: string;
  name: string;
  items: { exerciseId: string; exerciseName: string; replacedFrom: string | null }[];
}

export interface MemberListItem {
  id: string;
  name: string;
  nameKana: string | null;
  nickname: string | null;
  memberCode: string | null;
  age: number | null;
  tags: RiskTagCode[];
  lastVisitAt: string | null;
  pendingSuggestions: number;
  hasPersonal: boolean;
}

export interface MemberDevice {
  id: string;
  label: string | null;
  createdAt: string;
  lastUsedAt: string;
}

export interface Intake {
  id: string;
  medicalHistory: string[];
  painAreas: { area: string; nrs: number }[];
  symptoms: string | null;
  bpSystolic: number | null;
  bpDiastolic: number | null;
  fallHistory: number | null;
  createdAt: string;
}

export interface MemberDetail {
  id: string;
  name: string;
  nameKana: string | null;
  nickname: string | null;
  memberCode: string | null;
  birthDate: string | null;
  age: number | null;
  gender: string | null;
  phone: string | null;
  notes: string | null;
  inviteCode: string | null;
  inviteExpiresAt: string | null;
  hasPersonal: boolean;
  tags: MemberRiskTag[];
  latestIntake: Intake | null;
  lastKarte: KarteRecord | null;
  activePrescription: PrescriptionDetail | null;
  devices: MemberDevice[];
}

export interface KarteRecord {
  id: string;
  memberId: string;
  eventId: string | null;
  transcript: string;
  soap: { s: string; o: string; a: string; p: string };
  measurements: { item: string; value: string; side: string | null }[];
  contraindications: { name: string; exerciseId: string | null; reason: string }[];
  aiGenerated: boolean;
  createdAt: string;
}

export type TimelineItem =
  | { kind: 'event'; id: string; occurredAt: string; title: string; eventType: EventType; status: ParticipantStatus }
  | { kind: 'karte'; id: string; occurredAt: string; soap: KarteRecord['soap']; contraindications: string[] }
  | { kind: 'posture'; id: string; occurredAt: string; beforeImage: string | null; afterImage: string | null; summary: string; shared: boolean }
  | { kind: 'prescription'; id: string; occurredAt: string; title: string; itemCount: number; source: string }
  | { kind: 'exercise_week'; id: string; occurredAt: string; weekStart: string; doneDays: string[]; avgPain: number | null };

export interface Exercise {
  id: string;
  name: string;
  description: string;
  steps: string[];
  cautions: string;
  illustrationUrl: string | null;
  videoUrl: string | null;
  posture: 'standing' | 'sitting' | 'lying';
  contraindicatedTags: RiskTagCode[];
  alternativeExerciseId: string | null;
  defaultReps: number | null;
  defaultSets: number | null;
  defaultHoldSec: number | null;
}

export interface PrescriptionItem {
  id: string;
  exercise: Exercise;
  reps: number | null;
  sets: number | null;
  holdSec: number | null;
  frequency: string | null;
  note: string | null;
}

export interface PrescriptionDetail {
  id: string;
  memberId: string | null;
  memberName: string | null;
  memberCode: string | null;
  therapistName: string;
  title: string;
  note: string | null;
  source: string;
  status: string;
  createdAt: string;
  items: PrescriptionItem[];
}

export interface PrescriptionSuggestion {
  title: string;
  rationale: string;
  items: { exerciseId: string; reps: number | null; sets: number | null; holdSec: number | null; frequency: string | null; note: string | null }[];
}

export interface TodayChecklist {
  date: string;
  prescriptions: {
    prescription: PrescriptionDetail;
    completedItemIds: string[];
    isCompleted: boolean;
    painNrs: number | null;
  }[];
  streakDays: number;
  unreadCheers: number;
  nextEvent: EventSummary | null;
}

export interface PostureAssessment {
  id: string;
  memberId: string;
  eventId: string | null;
  phase: 'before' | 'after' | 'single';
  frontImageUrl: string | null;
  sideImageUrl: string | null;
  backImageUrl: string | null;
  raiseFrontImageUrl: string | null;
  raiseSideImageUrl: string | null;
  raiseBackImageUrl: string | null;
  analysis: AiPosture | null;
  createdAt: string;
}

export interface PostureReport {
  id: string;
  memberId: string;
  memberName: string;
  eventId: string | null;
  eventTitle: string | null;
  before: PostureAssessment;
  after: PostureAssessment;
  commentMember: string;
  commentTherapist: string;
  metricsDiff: Partial<Record<PostureMetric, number>>;
  sharedAt: string | null;
  createdAt: string;
}

export interface MemberPostureView {
  id: string;
  phase: 'before' | 'after' | 'single';
  frontImageUrl: string | null;
  sideImageUrl: string | null;
  backImageUrl: string | null;
  raiseFrontImageUrl: string | null;
  raiseSideImageUrl: string | null;
  raiseBackImageUrl: string | null;
  summaryMember: string | null;
  scores: AiPosture['scores'] | null;
  createdAt: string;
}

export interface PtEvalRecord {
  id: string;
  memberId: string;
  eventId: string | null;
  evalDate: string;
  note: string;
  createdAt: string;
}

export interface MachineLoadLog {
  machineId: string;
  logDate: string;
  loadValue: string;
  updatedAt: string;
}

export interface FeedComment {
  id: string;
  postId: string;
  senderId: string;
  senderNickname: string;
  message: string;
  createdAt: string;
  isMine: boolean;
}

export interface FeedPost {
  id: string;
  memberId: string;
  nickname: string;
  message: string;
  streakDays: number;
  createdAt: string;
  isMine: boolean;
  isSameClass: boolean;
  cheers: Record<CheerStamp, number>;
  myCheers: CheerStamp[];
  cheerUsers: string[];
  totalCheers: number;
  comments: FeedComment[];
}

export interface ChatRoom {
  eventId: string;
  title: string;
  startAt: string;
  venue: string | null;
  participantCount: number;
  lastMessage: {
    senderName: string;
    message: string;
    createdAt: string;
  } | null;
}

export interface ChatMessage {
  id: string;
  eventId: string;
  senderId: string;
  senderName: string;
  senderRole: Role;
  message: string;
  createdAt: string;
  isMine: boolean;
}

export interface DashboardData {
  todayEvents: EventSummary[];
  upcomingEvents: EventSummary[];
  pendingSuggestions: { memberId: string; name: string; count: number }[];
  lowAdherence: { memberId: string; name: string; doneDays: number }[];
  painIncrease: { memberId: string; name: string; latestPain: number }[];
  aiMode: 'gemini' | 'mock';
  model: string;
}

export interface DailyConditionLog {
  id: string;
  memberId: string;
  logDate: string;
  condition: number | null;
  weather: string | null;
  fatigue: number | null;
  painNrs: number | null;
  steps: number | null;
  memo: string | null;
  updatedAt: string;
}

export interface PeriodicEvaluation {
  id: string;
  memberId: string;
  evalDate: string;
  cs30: number | null;
  gripR: number | null;
  gripL: number | null;
  oneLegR: number | null;
  oneLegL: number | null;
  tug: number | null;
  ringTest: 'Y' | 'N' | null;
  advice: string | null;
  nextGoal: string | null;
  createdAt: string;
}

export interface CheckSheetCatalogItem {
  id: string;
  num: number;
  label: string;
}

export interface CheckSheetEntry {
  dayNumber: number;
  checkedDate: string | null;
  items: string[];
  updatedAt: string;
}

export interface CheckSheetData {
  catalog: CheckSheetCatalogItem[];
  goalText: string;
  entries: CheckSheetEntry[];
}

export interface MemberCheckSheetSummary {
  memberId: string;
  memberName: string;
  memberCode: string | null;
  goalText: string;
  completedDays: number;
  qualifiedDays: number;
  entries: CheckSheetEntry[];
}
