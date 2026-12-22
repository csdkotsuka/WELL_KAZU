import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  ClipboardList,
  FileText,
  Mail,
  Mic,
  Sparkles,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { PARTICIPANT_STATUS_LABEL, RISK_TAGS, type RiskTagCode } from '../../../shared/constants';
import type { CheckSheetCatalogItem, MemberCheckSheetSummary, MemberDetail, TimelineItem } from '../../../shared/types';
import { SendMessageModal } from '../../components/SendMessageModal';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal, PageHeader, RiskTagBadge } from '../../components/ui';
import { CheckSheetMatrix } from '../../components/wellness/CheckSheetTable';
import { PeriodicEvalSection } from '../../components/wellness/PeriodicEvalSection';
import { ApiClientError, api } from '../../lib/api';
import { adminMemberDisplayName, formatDateJst, formatDateTimeJst } from '../../lib/format';

export function MemberDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [member, setMember] = useState<MemberDetail | null>(null);
  const [msgModalOpen, setMsgModalOpen] = useState(false);
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [checkSheet, setCheckSheet] = useState<MemberCheckSheetSummary | null>(null);
  const [checkSheetCatalog, setCheckSheetCatalog] = useState<CheckSheetCatalogItem[]>([]);
  const [tab, setTab] = useState<'profile' | 'eval' | 'posture' | 'prescription' | 'timeline'>('profile');
  const [filterKind, setFilterKind] = useState<string>('all');
  const [showIntakeForm, setShowIntakeForm] = useState(false);
  const [addTagCode, setAddTagCode] = useState<RiskTagCode>('knee');

  // 基本情報フォーム
  const [editName, setEditName] = useState('');
  const [editNameKana, setEditNameKana] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [editBirthDate, setEditBirthDate] = useState('');
  const [editGender, setEditGender] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');
  const [profileSaved, setProfileSaved] = useState(false);

  // 問診フォーム
  const [symptoms, setSymptoms] = useState('');
  const [bpSys, setBpSys] = useState('');
  const [bpDia, setBpDia] = useState('');
  const [falls, setFalls] = useState('0');
  const [historyText, setHistoryText] = useState('');

  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [m, tl, sheets, cat] = await Promise.all([
        api.get<MemberDetail>(`/members/${id}`),
        api.get<TimelineItem[]>(`/members/${id}/timeline${filterKind === 'all' ? '' : `?types=${filterKind}`}`),
        api.get<MemberCheckSheetSummary[]>('/check-sheets').catch(() => [] as MemberCheckSheetSummary[]),
        api.get<CheckSheetCatalogItem[]>('/check-sheets/catalog').catch(() => [] as CheckSheetCatalogItem[]),
      ]);
      setMember(m);
      setTimeline(tl);
      setCheckSheet(sheets.find((s) => s.memberId === id) ?? null);
      setCheckSheetCatalog(cat);
      setEditName(m.name);
      setEditNameKana(m.nameKana ?? '');
      setEditNickname(m.nickname ?? '');
      setEditBirthDate(m.birthDate ?? '');
      setEditGender(m.gender ?? '');
      setEditPhone(m.phone ?? '');
      setEditNotes(m.notes ?? '');
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    }
  }, [id, filterKind]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setErr(null);
    setProfileSaved(false);
    try {
      await api.patch(`/members/${id}`, {
        name: editName.trim(),
        nameKana: editNameKana.trim() || null,
        nickname: editNickname.trim() || null,
        birthDate: editBirthDate.trim() || null,
        gender: editGender.trim() || null,
        phone: editPhone.trim() || null,
        notes: editNotes.trim() || null,
      });
      setProfileSaved(true);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function reviewTag(tagId: string, status: 'approved' | 'rejected') {
    await api.patch(`/risk-tags/${tagId}`, { status });
    await load();
  }

  async function analyzeTags() {
    if (!id) return;
    setBusy(true);
    setErr(null);
    try {
      await api.post(`/members/${id}/risk-tags/analyze`);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'AI分析に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function addManualTag() {
    if (!id) return;
    await api.post(`/members/${id}/risk-tags`, { tagCode: addTagCode });
    await load();
  }

  async function saveIntake(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    try {
      await api.post(`/members/${id}/intake`, {
        medicalHistory: historyText
          .split(/[、,]/)
          .map((s) => s.trim())
          .filter(Boolean),
        painAreas: [],
        symptoms,
        bpSystolic: bpSys ? Number(bpSys) : null,
        bpDiastolic: bpDia ? Number(bpDia) : null,
        fallHistory: Number(falls) || 0,
      });
      setShowIntakeForm(false);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function revokeDevice(deviceId: string) {
    if (!id) return;
    await api.del(`/members/${id}/devices/${deviceId}`);
    await load();
  }

  async function deleteMember() {
    if (!id) return;
    setDeleting(true);
    setErr(null);
    try {
      await api.del(`/members/${id}`);
      nav('/t/members', { replace: true });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '削除に失敗しました');
      setDeleteModalOpen(false);
    } finally {
      setDeleting(false);
    }
  }

  if (!member) return <LoadingCard />;

  const displayName = adminMemberDisplayName(member.name, member.nickname);

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${displayName}${member.age !== null ? ` (${member.age}歳)` : ''}`}
        subtitle={`管理ID: ${member.id.slice(0, 8)}…`}
        backTo={
          <Link to="/t/members" className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-700">
            <ArrowLeft className="h-4 w-4" />
            参加者一覧へ
          </Link>
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Btn variant="secondary" onClick={() => setMsgModalOpen(true)}>
              <Mail className="h-4 w-4" />
              連絡する
            </Btn>
            <Btn variant="secondary" onClick={() => setDeleteModalOpen(true)} className="text-rose-800">
              <Trash2 className="h-4 w-4" />
              削除
            </Btn>
          </div>
        }
      />

      <ErrorBanner message={err} />

      {/* タブ切り替え（1画面完結） */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['profile', '基本情報・問診'],
            ['eval', '体力測定・カルテ'],
            ...(member.hasPersonal ? ([['posture', '姿勢分析']] as const) : []),
            ['prescription', 'チェックリスト'],
            ['timeline', '履歴'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setTab(k);
              setProfileSaved(false);
            }}
            className={`min-h-12 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
              tab === k
                ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
                : 'bg-white/85 text-slate-900 hover:bg-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* タブ1: 基本情報・リスクタグ・問診 */}
      {tab === 'profile' && (
        <div className="grid gap-5 lg:grid-cols-2">
          {/* 基本情報編集フォーム（インライン） */}
          <GlassCard className="space-y-3">
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <User className="h-5 w-5 text-sky-700" />
              基本情報・名前の編集
            </h2>
            <form onSubmit={(e) => void saveProfile(e)} className="space-y-3">
              <div>
                <label htmlFor="ed-name" className="mb-1 block text-xs font-extrabold text-slate-800">
                  お名前（必須）
                </label>
                <input
                  id="ed-name"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
                />
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="ed-kana" className="mb-1 block text-xs font-extrabold text-slate-800">
                    ふりがな
                  </label>
                  <input
                    id="ed-kana"
                    value={editNameKana}
                    onChange={(e) => setEditNameKana(e.target.value)}
                    placeholder="やまだ はなこ"
                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="ed-nick" className="mb-1 block text-xs font-extrabold text-slate-800">
                    ニックネーム
                  </label>
                  <input
                    id="ed-nick"
                    value={editNickname}
                    onChange={(e) => setEditNickname(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                  />
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="ed-birth" className="mb-1 block text-xs font-extrabold text-slate-800">
                    生年月日
                  </label>
                  <input
                    id="ed-birth"
                    type="date"
                    value={editBirthDate}
                    onChange={(e) => setEditBirthDate(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="ed-gender" className="mb-1 block text-xs font-extrabold text-slate-800">
                    性別
                  </label>
                  <select
                    id="ed-gender"
                    value={editGender}
                    onChange={(e) => setEditGender(e.target.value)}
                    className="w-full min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                  >
                    <option value="">未設定</option>
                    <option value="女性">女性</option>
                    <option value="男性">男性</option>
                    <option value="その他">その他</option>
                  </select>
                </div>
              </div>
              <div>
                <label htmlFor="ed-phone" className="mb-1 block text-xs font-extrabold text-slate-800">
                  電話番号
                </label>
                <input
                  id="ed-phone"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  placeholder="090-0000-0000"
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ed-notes" className="mb-1 block text-xs font-extrabold text-slate-800">
                  メモ
                </label>
                <textarea
                  id="ed-notes"
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold text-slate-900"
                />
              </div>
              <Btn type="submit" disabled={busy} className="w-full">
                {busy ? '保存中…' : '基本情報を保存する'}
              </Btn>
              {profileSaved && (
                <p className="rounded-xl bg-emerald-100 p-2.5 text-center text-sm font-black text-emerald-950">
                  基本情報を保存しました！
                </p>
              )}
            </form>
          </GlassCard>

          <div className="space-y-4">
            {/* リスクタグ */}
            <GlassCard className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-slate-900">リスクタグ</h2>
                <Btn variant="secondary" disabled={busy} onClick={() => void analyzeTags()}>
                  <Sparkles className="h-4 w-4" />
                  AI再判定
                </Btn>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {member.tags
                  .filter((t) => t.status === 'approved')
                  .map((t) => (
                    <RiskTagBadge key={t.id} code={t.code} />
                  ))}
              </div>

              {member.tags
                .filter((t) => t.status === 'suggested')
                .map((t) => (
                  <div key={t.id} className="rounded-2xl border-2 border-amber-400 bg-amber-50 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <RiskTagBadge code={t.code} size="sm" />
                      <span className="text-xs font-extrabold text-amber-950">AI提案</span>
                    </div>
                    {t.reason && <p className="text-xs font-bold text-slate-800">{t.reason}</p>}
                    <div className="flex gap-2">
                      <Btn onClick={() => void reviewTag(t.id, 'approved')} className="flex-1">
                        <Check className="h-4 w-4" />
                        承認
                      </Btn>
                      <Btn variant="secondary" onClick={() => void reviewTag(t.id, 'rejected')} className="flex-1">
                        <X className="h-4 w-4" />
                        却下
                      </Btn>
                    </div>
                  </div>
                ))}

              <div className="flex gap-2 pt-1">
                <select
                  aria-label="手動でリスクタグを追加"
                  value={addTagCode}
                  onChange={(e) => setAddTagCode(e.target.value as RiskTagCode)}
                  className="min-h-11 flex-1 rounded-xl border border-slate-300 bg-white px-2.5 text-sm font-bold text-slate-900"
                >
                  {RISK_TAGS.map((t) => (
                    <option key={t.code} value={t.code}>
                      {t.icon} {t.label}
                    </option>
                  ))}
                </select>
                <Btn variant="secondary" onClick={() => void addManualTag()}>
                  追加
                </Btn>
              </div>
            </GlassCard>

            {/* 問診 */}
            <GlassCard className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-slate-900">問診情報</h2>
                <button
                  type="button"
                  onClick={() => setShowIntakeForm((v) => !v)}
                  className="text-sm font-extrabold text-sky-800 underline"
                >
                  {showIntakeForm ? '閉じる' : '問診を追加'}
                </button>
              </div>
              {showIntakeForm ? (
                <form onSubmit={(e) => void saveIntake(e)} className="space-y-2.5 text-sm">
                  <input
                    aria-label="既往歴（カンマ区切り）"
                    value={historyText}
                    onChange={(e) => setHistoryText(e.target.value)}
                    placeholder="既往歴（例: 高血圧, 変形性膝関節症）"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  />
                  <textarea
                    aria-label="症状"
                    value={symptoms}
                    onChange={(e) => setSymptoms(e.target.value)}
                    placeholder="気になる症状・痛み"
                    rows={2}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 font-bold"
                  />
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                    <input
                      aria-label="収縮期血圧"
                      type="number"
                      placeholder="最高血圧"
                      value={bpSys}
                      onChange={(e) => setBpSys(e.target.value)}
                      className="min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold"
                    />
                    <input
                      aria-label="拡張期血圧"
                      type="number"
                      placeholder="最低血圧"
                      value={bpDia}
                      onChange={(e) => setBpDia(e.target.value)}
                      className="min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold"
                    />
                    <input
                      aria-label="転倒回数"
                      type="number"
                      placeholder="転倒回数"
                      value={falls}
                      onChange={(e) => setFalls(e.target.value)}
                      className="min-w-0 rounded-xl border border-slate-300 bg-white px-2.5 py-2 font-bold"
                    />
                  </div>
                  <Btn type="submit" disabled={busy} className="w-full">
                    問診を保存
                  </Btn>
                </form>
              ) : member.latestIntake ? (
                <div className="space-y-1 text-sm font-bold text-slate-800">
                  <p>既往歴: {member.latestIntake.medicalHistory.join('・') || 'なし'}</p>
                  <p>症状: {member.latestIntake.symptoms || '特記なし'}</p>
                  {member.latestIntake.bpSystolic && (
                    <p>
                      血圧: {member.latestIntake.bpSystolic}/{member.latestIntake.bpDiastolic ?? '-'} mmHg
                    </p>
                  )}
                  <p>過去1年の転倒: {member.latestIntake.fallHistory ?? 0} 回</p>
                </div>
              ) : (
                <p className="text-sm font-bold text-slate-600">問診が未登録です。</p>
              )}
            </GlassCard>

            {/* 連携端末 */}
            {member.devices.length > 0 && (
              <GlassCard className="space-y-2">
                <h2 className="text-base font-black text-slate-900">連携中のスマホ端末</h2>
                <ul className="space-y-2">
                  {member.devices.map((d) => (
                    <li key={d.id} className="flex items-center justify-between text-xs font-bold text-slate-700">
                      <span>
                        {d.label ?? '端末'}（最終 {formatDateJst(d.lastUsedAt)}）
                      </span>
                      <button
                        type="button"
                        aria-label="端末連携を解除"
                        onClick={() => void revokeDevice(d.id)}
                        className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </GlassCard>
            )}
          </div>
        </div>
      )}

      {/* タブ2: 体力測定・カルテ */}
      {tab === 'eval' && (
        <div className="space-y-4">
          <PeriodicEvalSection memberId={member.id} />

          <GlassCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
                <FileText className="h-5 w-5 text-indigo-700" />
                前回の指導内容・音声カルテ
              </h2>
              <div className="flex flex-wrap gap-2">
                <Link to={`/t/members/${member.id}/karte/new`}>
                  <Btn>
                    <Mic className="h-4 w-4" />
                    音声カルテを作成
                  </Btn>
                </Link>
                {member.hasPersonal && (
                  <Link to={`/t/members/${member.id}/posture/new`}>
                    <Btn variant="secondary">
                      <Camera className="h-4 w-4" />
                      画像の姿勢分析を行う
                    </Btn>
                  </Link>
                )}
              </div>
            </div>

            {member.lastKarte ? (
              <div className="space-y-1 rounded-2xl bg-white/90 p-4 text-sm font-bold text-slate-800">
                <p className="text-xs text-slate-600">{formatDateJst(member.lastKarte.createdAt)}</p>
                <p>S: {member.lastKarte.soap.s}</p>
                <p>O: {member.lastKarte.soap.o}</p>
                <p>A: {member.lastKarte.soap.a}</p>
                <p>P: {member.lastKarte.soap.p}</p>
              </div>
            ) : (
              <p className="text-sm font-bold text-slate-600">まだカルテ記録がありません。</p>
            )}
          </GlassCard>
        </div>
      )}

      {/* タブ2.5: 姿勢分析（パーソナル登録者のみ） */}
      {tab === 'posture' && member.hasPersonal && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
                <Camera className="h-5 w-5 text-violet-700" />
                画像の姿勢分析（Before / After）
              </h2>
              <p className="text-sm font-bold text-slate-700">
                正面・側面の写真から姿勢バランスをAI分析し、Before/After比較レポートを作成します。
              </p>
            </div>
            <Link to={`/t/members/${member.id}/posture/new`}>
              <Btn>
                <Camera className="h-4 w-4" />
                画像の姿勢分析を行う
              </Btn>
            </Link>
          </div>

          {timeline.filter((t) => t.kind === 'posture').length === 0 ? (
            <p className="py-4 text-center text-sm font-bold text-slate-600">まだ姿勢分析レポートがありません。</p>
          ) : (
            <ul className="space-y-3">
              {timeline
                .filter((t): t is Extract<TimelineItem, { kind: 'posture' }> => t.kind === 'posture')
                .map((item) => (
                  <li key={item.id} className="rounded-2xl border border-slate-200 bg-white/95 p-4 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-extrabold text-slate-600">{formatDateTimeJst(item.occurredAt)}</span>
                      <Link to={`/t/posture-reports/${item.id}`} className="text-sm font-extrabold text-sky-800 underline">
                        レポートを開く
                      </Link>
                    </div>
                    <p className="text-sm font-bold text-slate-900">{item.summary}</p>
                  </li>
                ))}
            </ul>
          )}
        </GlassCard>
      )}

      {/* タブ3: 自主トレ処方・チェックリスト（統一表示・読み取り専用） */}
      {tab === 'prescription' && (
        <div className="space-y-5">
          <GlassCard className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
                  <ClipboardList className="h-5 w-5 text-orange-700" />
                  30日チェックリスト（統一表示）
                </h2>
                {checkSheet?.goalText && (
                  <p className="mt-0.5 text-sm font-bold text-slate-700">目標: {checkSheet.goalText}</p>
                )}
              </div>
              <div className="flex items-center gap-2 text-xs font-black">
                <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-950">
                  2種目以上: {checkSheet?.qualifiedDays ?? 0} / 30日
                </span>
                <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
                  記録日数: {checkSheet?.completedDays ?? 0}日
                </span>
              </div>
            </div>

            <CheckSheetMatrix catalog={checkSheetCatalog} entries={checkSheet?.entries ?? []} />
          </GlassCard>
        </div>
      )}

      {/* タブ4: 統合タイムライン */}
      {tab === 'timeline' && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="text-xl font-black text-slate-900">統合タイムライン</h2>
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  ['all', 'すべて'],
                  ['event', '集団・予約'],
                  ['karte', 'カルテ'],
                  ['posture', '姿勢'],
                  ['prescription', '処方'],
                  ['exercise_week', '自主トレ実績'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFilterKind(k)}
                  className={`min-h-9 rounded-full px-3 py-1 text-xs font-extrabold ${
                    filterKind === k
                      ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {timeline.length === 0 ? (
            <p className="py-6 text-center text-sm font-bold text-slate-600">タイムラインの記録がありません。</p>
          ) : (
            <ol className="space-y-3 border-l-2 border-slate-300 pl-4">
              {timeline.map((item) => (
                <li key={item.id} className="rounded-2xl border border-slate-200 bg-white/95 p-4">
                  <p className="text-xs font-extrabold text-slate-600">{formatDateTimeJst(item.occurredAt)}</p>
                  {item.kind === 'event' && (
                    <div className="mt-1 flex items-center gap-2">
                      <Calendar className="h-4 w-4 text-sky-700" />
                      <span className="font-black text-slate-900">{item.title}</span>
                      <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-extrabold text-slate-800">
                        {PARTICIPANT_STATUS_LABEL[item.status]}
                      </span>
                    </div>
                  )}
                  {item.kind === 'karte' && (
                    <div className="mt-1 space-y-1 text-sm font-bold text-slate-800">
                      <p className="flex items-center gap-1.5 font-black text-slate-900">
                        <FileText className="h-4 w-4 text-indigo-700" />
                        評価・施術カルテ
                      </p>
                      <p>S: {item.soap.s}</p>
                      <p>A: {item.soap.a}</p>
                      <p>P: {item.soap.p}</p>
                      {item.contraindications.length > 0 && (
                        <p className="text-xs font-black text-rose-800">禁忌: {item.contraindications.join('・')}</p>
                      )}
                    </div>
                  )}
                  {item.kind === 'posture' && (
                    <div className="mt-1 space-y-2">
                      <div className="flex items-center justify-between">
                        <p className="flex items-center gap-1.5 font-black text-slate-900">
                          <Camera className="h-4 w-4 text-emerald-700" />
                          姿勢Before/Afterレポート
                        </p>
                        <Link to={`/t/posture-reports/${item.id}`} className="text-xs font-extrabold text-sky-800 underline">
                          レポートを開く
                        </Link>
                      </div>
                      <p className="text-sm font-bold text-slate-800">{item.summary}</p>
                    </div>
                  )}
                  {item.kind === 'prescription' && (
                    <div className="mt-1 flex items-center justify-between">
                      <p className="font-black text-slate-900">
                        自主トレ処方: {item.title}（{item.itemCount}種目）
                      </p>
                      <Link to={`/print/prescriptions/${item.id}`} className="text-xs font-extrabold text-sky-800 underline">
                        A4印刷
                      </Link>
                    </div>
                  )}
                  {item.kind === 'exercise_week' && (
                    <div className="mt-1 text-sm font-bold text-slate-800">
                      <p className="font-black text-emerald-900">
                        自主トレ実施（{item.weekStart}〜の週）: {item.doneDays.length}日達成
                        {item.avgPain !== null ? ` / 平均痛みNRS ${item.avgPain}` : ''}
                      </p>
                    </div>
                  )}
                </li>
              ))}
            </ol>
          )}
        </GlassCard>
      )}

      <SendMessageModal
        open={msgModalOpen}
        onClose={() => setMsgModalOpen(false)}
        memberIds={[member.id]}
        recipientLabel={displayName}
      />

      <Modal open={deleteModalOpen} title="この参加者を削除しますか？" onClose={() => setDeleteModalOpen(false)}>
        <div className="mt-4 space-y-4 text-left">
          <p className="text-base font-bold text-slate-800">
            <span className="font-black text-slate-900">{displayName}</span> さんのデータを完全に削除します。この操作は元に戻せません。
          </p>
          <div className="flex gap-2">
            <Btn variant="secondary" onClick={() => setDeleteModalOpen(false)} className="flex-1">
              キャンセル
            </Btn>
            <Btn
              disabled={deleting}
              onClick={() => void deleteMember()}
              className="flex-1 bg-rose-700 text-white hover:bg-rose-800"
            >
              {deleting ? '削除中…' : '削除する'}
            </Btn>
          </div>
        </div>
      </Modal>
    </div>
  );
}
