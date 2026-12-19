import {
  ArrowLeft,
  Calendar,
  Camera,
  Check,
  ClipboardList,
  FileText,
  Mic,
  Pencil,
  Printer,
  QrCode,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useParams } from 'react-router-dom';
import { PARTICIPANT_STATUS_LABEL, RISK_TAGS, type RiskTagCode } from '../../../shared/constants';
import type { MemberDetail, TimelineItem } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal, PageHeader, RiskTagBadge } from '../../components/ui';
import { PeriodicEvalSection } from '../../components/wellness/PeriodicEvalSection';
import { ApiClientError, api } from '../../lib/api';
import { absUrl, formatDateJst, formatDateTimeJst } from '../../lib/format';

export function MemberDetailPage() {
  const { id } = useParams();
  const [member, setMember] = useState<MemberDetail | null>(null);
  const [timeline, setTimeline] = useState<TimelineItem[]>([]);
  const [filterKind, setFilterKind] = useState<string>('all');
  const [showInviteQr, setShowInviteQr] = useState(false);
  const [showIntakeForm, setShowIntakeForm] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);
  const [addTagCode, setAddTagCode] = useState<RiskTagCode>('knee');

  // プロフィール編集フォーム
  const [editName, setEditName] = useState('');
  const [editNameKana, setEditNameKana] = useState('');
  const [editNickname, setEditNickname] = useState('');
  const [editBirthDate, setEditBirthDate] = useState('');
  const [editGender, setEditGender] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editNotes, setEditNotes] = useState('');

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
      const [m, tl] = await Promise.all([
        api.get<MemberDetail>(`/members/${id}`),
        api.get<TimelineItem[]>(`/members/${id}/timeline${filterKind === 'all' ? '' : `?types=${filterKind}`}`),
      ]);
      setMember(m);
      setTimeline(tl);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    }
  }, [id, filterKind]);

  useEffect(() => {
    void load();
  }, [load]);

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

  async function reissueInvite() {
    if (!id) return;
    await api.post(`/members/${id}/invite`);
    await load();
    setShowInviteQr(true);
  }

  async function revokeDevice(deviceId: string) {
    if (!id) return;
    await api.del(`/members/${id}/devices/${deviceId}`);
    await load();
  }

  function openEditProfile() {
    if (!member) return;
    setEditName(member.name);
    setEditNameKana(member.nameKana ?? '');
    setEditNickname(member.nickname ?? '');
    setEditBirthDate(member.birthDate ?? '');
    setEditGender(member.gender ?? '');
    setEditPhone(member.phone ?? '');
    setEditNotes(member.notes ?? '');
    setErr(null);
    setShowEditProfile(true);
  }

  async function saveProfile(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setErr(null);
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
      setShowEditProfile(false);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  if (!member) return <LoadingCard />;

  const inviteUrl = member.inviteCode ? absUrl(`/q/i/${member.inviteCode}`) : '';

  return (
    <div className="space-y-5">
      <PageHeader
        title={`${member.name}${member.age !== null ? ` (${member.age}歳)` : ''}`}
        subtitle={`会員ID: ${member.memberCode ?? '未発行'} / ニックネーム: ${member.nickname ?? '-'}`}
        backTo={
          <Link to="/t/members" className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-700">
            <ArrowLeft className="h-4 w-4" />
            参加者一覧へ
          </Link>
        }
        action={
          <div className="flex flex-wrap gap-2">
            <Btn variant="secondary" onClick={openEditProfile}>
              <Pencil className="h-4 w-4" />
              名前・基本情報編集
            </Btn>
            <Btn variant="secondary" onClick={() => void reissueInvite()}>
              <QrCode className="h-4 w-4" />
              招待QR
            </Btn>
            <Link to={`/t/members/${member.id}/karte/new`}>
              <Btn>
                <Mic className="h-4 w-4" />
                音声カルテ
              </Btn>
            </Link>
            <Link to={`/t/members/${member.id}/posture/new`}>
              <Btn variant="secondary">
                <Camera className="h-4 w-4" />
                姿勢撮影
              </Btn>
            </Link>
            <Link to={`/t/members/${member.id}/prescriptions/new`}>
              <Btn variant="secondary">
                <ClipboardList className="h-4 w-4" />
                自主トレ処方
              </Btn>
            </Link>
          </div>
        }
      />

      <ErrorBanner message={err} />

      <div className="grid gap-5 lg:grid-cols-3">
        {/* 左カラム：プロフィール・リスク・前回サマリー・問診 */}
        <div className="space-y-4">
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

            {/* 未承認AI提案 */}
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

          {/* 前回の指導内容サマリー */}
          <GlassCard className="space-y-2">
            <h2 className="text-lg font-black text-slate-900">前回の指導内容</h2>
            {member.lastKarte ? (
              <div className="space-y-1 text-sm font-bold text-slate-800">
                <p className="text-xs text-slate-600">{formatDateJst(member.lastKarte.createdAt)}</p>
                <p>A: {member.lastKarte.soap.a}</p>
                <p>P: {member.lastKarte.soap.p}</p>
              </div>
            ) : (
              <p className="text-sm font-bold text-slate-600">まだカルテ記録がありません。</p>
            )}

            {member.activePrescription && (
              <div className="mt-2 rounded-2xl bg-white/90 p-3">
                <div className="flex items-center justify-between">
                  <p className="text-sm font-black text-slate-900">{member.activePrescription.title}</p>
                  <Link
                    to={`/print/prescriptions/${member.activePrescription.id}`}
                    className="inline-flex items-center gap-1 text-xs font-extrabold text-sky-800 underline"
                  >
                    <Printer className="h-3.5 w-3.5" />
                    A4印刷
                  </Link>
                </div>
                <ul className="mt-1 list-disc pl-4 text-xs font-bold text-slate-700">
                  {member.activePrescription.items.map((it) => (
                    <li key={it.id}>{it.exercise.name}</li>
                  ))}
                </ul>
              </div>
            )}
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

        {/* 右カラム：統合タイムライン + Cheer 定期評価 */}
        <div className="space-y-4 lg:col-span-2">
          <PeriodicEvalSection memberId={member.id} />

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
                      filterKind === k ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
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
        </div>
      </div>

      {/* 個人招待QRモーダル */}
      <Modal open={showInviteQr} title={`${member.name} さん専用 招待QR`} onClose={() => setShowInviteQr(false)}>
        <p className="mt-1 text-sm font-bold text-slate-700">会員ID: {member.memberCode}</p>
        <div className="my-5 flex justify-center rounded-3xl border-2 border-slate-200 p-5">
          <QRCodeSVG value={inviteUrl} size={220} level="M" />
        </div>
        <div className="rounded-2xl bg-slate-100 p-2.5 text-xs font-bold break-all text-slate-700">
          <a href={inviteUrl} target="_blank" rel="noreferrer" className="underline">
            {inviteUrl}
          </a>
        </div>
      </Modal>

      {/* 基本情報・名前編集モーダル */}
      <Modal open={showEditProfile} title="基本情報・名前の編集" onClose={() => setShowEditProfile(false)}>
        <form onSubmit={(e) => void saveProfile(e)} className="mt-4 space-y-3 text-left">
          <div>
            <label htmlFor="ed-name" className="mb-1 block text-xs font-extrabold text-slate-800">
              お名前（必須）
            </label>
            <input
              id="ed-name"
              required
              value={editName}
              onChange={(e) => setEditName(e.target.value)}
              placeholder="例: 山田 花子"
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
                placeholder="ヤマダ ハナコ"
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
            {busy ? '保存中…' : '変更を保存する'}
          </Btn>
        </form>
      </Modal>
    </div>
  );
}
