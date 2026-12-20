import {
  AlertOctagon,
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Pencil,
  Printer,
  QrCode,
  Send,
  ShieldAlert,
  UserCheck,
  UserPlus,
} from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { computeEventStatus, findRiskTag, PARTICIPANT_STATUS_LABEL, roundTo10Min } from '../../../shared/constants';
import type {
  BroadcastPreviewItem,
  EventDetail,
  Exercise,
  MemberListItem,
  Participant,
  ParticipantStatus,
  RiskGroup,
} from '../../../shared/types';
import {
  EventStatusBadge,
  FlyerImagePicker,
  TimeSelect10Min,
  uploadEventFlyer,
  VenueInputField,
} from '../../components/EventFormFields';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal, PageHeader, RiskTagBadge } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { absUrl, formatDateTimeJst } from '../../lib/format';

function isoToJstParts(iso: string): { date: string; time: string } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { date: '2026-12-01', time: '10:00' };
  const jst = new Date(d.getTime() + 9 * 3600_000);
  return {
    date: jst.toISOString().slice(0, 10),
    time: roundTo10Min(jst.toISOString().slice(11, 16)),
  };
}

export function EventDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [ev, setEv] = useState<EventDetail | null>(null);
  const [pastVenues, setPastVenues] = useState<string[]>([]);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [groups, setGroups] = useState<RiskGroup[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [allMembers, setAllMembers] = useState<MemberListItem[]>([]);
  const [tab, setTab] = useState<'participants' | 'progress' | 'risk' | 'broadcast' | 'edit'>('participants');
  const [showQr, setShowQr] = useState(false);
  const [addMemberId, setAddMemberId] = useState('');
  const [showNewMember, setShowNewMember] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBirth, setNewBirth] = useState('1955-01-01');

  // イベント情報編集
  const [editTitle, setEditTitle] = useState('');
  const [editDate, setEditDate] = useState('');
  const [editStartTime, setEditStartTime] = useState('10:00');
  const [editEndTime, setEditEndTime] = useState('11:30');
  const [editVenue, setEditVenue] = useState('');
  const [editCapacity, setEditCapacity] = useState(20);
  const [editCancelled, setEditCancelled] = useState(false);
  const [editDesc, setEditDesc] = useState('');
  const [editSaved, setEditSaved] = useState(false);
  const [flyerVersion, setFlyerVersion] = useState(0);

  // 復習メニュー配信
  const [menuTitle, setMenuTitle] = useState('本日の復習メニュー');
  const [selectedExIds, setSelectedExIds] = useState<string[]>([]);
  const [preview, setPreview] = useState<{ title: string; members: BroadcastPreviewItem[] } | null>(null);
  const [broadcastResult, setBroadcastResult] = useState<string | null>(null);

  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      const [detail, parts, grps, exs, mems, venues] = await Promise.all([
        api.get<EventDetail>(`/events/${id}`),
        api.get<Participant[]>(`/events/${id}/participants`),
        api.get<RiskGroup[]>(`/events/${id}/risk-groups`),
        api.get<Exercise[]>('/exercises'),
        api.get<MemberListItem[]>('/members'),
        api.get<string[]>('/events/venues').catch(() => [] as string[]),
      ]);
      setEv(detail);
      setPastVenues(venues);
      setParticipants(parts);
      setGroups(grps);
      setExercises(exs);
      setAllMembers(mems);

      // 編集フォームへ反映
      const s = isoToJstParts(detail.startAt);
      const e = isoToJstParts(detail.endAt);
      setEditTitle(detail.title);
      setEditDate(s.date);
      setEditStartTime(s.time);
      setEditEndTime(e.time);
      setEditVenue(detail.venue ?? '');
      setEditCapacity(detail.capacity);
      setEditCancelled(detail.status === 'cancelled');
      setEditDesc(detail.description ?? '');

      if (detail.reviewPrescription) {
        setMenuTitle(detail.reviewPrescription.title);
        setSelectedExIds(detail.reviewPrescription.items.map((i) => i.exercise.id));
      }
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveEventInfo(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setErr(null);
    setEditSaved(false);
    try {
      const startAt = `${editDate}T${editStartTime}:00+09:00`;
      const endAt = `${editDate}T${editEndTime}:00+09:00`;
      const status = computeEventStatus(editCancelled ? 'cancelled' : 'scheduled', startAt, endAt);
      await api.patch(`/events/${id}`, {
        title: editTitle.trim(),
        venue: editVenue.trim(),
        description: editDesc.trim(),
        startAt,
        endAt,
        capacity: Number(editCapacity) || 20,
        status,
      });
      setEditSaved(true);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '更新に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onUploadFlyer(file: File) {
    if (!id) return;
    setBusy(true);
    setErr(null);
    try {
      await uploadEventFlyer(id, file);
      setFlyerVersion((v) => v + 1);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'フライヤーの登録に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onDeleteFlyer() {
    if (!id) return;
    setBusy(true);
    setErr(null);
    try {
      await api.del(`/events/${id}/flyer`);
      setFlyerVersion((v) => v + 1);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'フライヤーの削除に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function toggleStatus(memberId: string, status: ParticipantStatus) {
    if (!id) return;
    try {
      await api.patch(`/events/${id}/participants/${memberId}`, { status });
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '更新に失敗しました');
    }
  }

  async function addParticipant() {
    if (!id || !addMemberId) return;
    try {
      await api.post(`/events/${id}/participants`, { memberId: addMemberId, attended: true });
      setAddMemberId('');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '追加に失敗しました');
    }
  }

  async function saveReviewMenuAndPreview() {
    if (!id || selectedExIds.length === 0) return;
    setErr(null);
    setBusy(true);
    try {
      const items = selectedExIds.map((exId) => {
        const ex = exercises.find((e) => e.id === exId);
        return {
          exerciseId: exId,
          reps: ex?.defaultReps ?? null,
          sets: ex?.defaultSets ?? null,
          holdSec: ex?.defaultHoldSec ?? null,
          frequency: '毎日',
          note: null,
        };
      });
      await api.put(`/events/${id}/review-menu`, { title: menuTitle, items });
      const prev = await api.post<{ title: string; members: BroadcastPreviewItem[] }>(`/events/${id}/broadcast/preview`);
      setPreview(prev);
      setBroadcastResult(null);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function executeBroadcast() {
    if (!id) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await api.post<{ deliveredCount: number }>(`/events/${id}/broadcast`);
      setBroadcastResult(`${res.deliveredCount} 名の出席者へ復習メニューを配信しました！`);
      setPreview(null);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '配信に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function createAndAddMember(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setBusy(true);
    setErr(null);
    try {
      const created = await api.post<{ id: string }>('/members', { name: newName, birthDate: newBirth });
      await api.post(`/events/${id}/participants`, { memberId: created.id, attended: true });
      setShowNewMember(false);
      setNewName('');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '登録に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  if (!ev) return <LoadingCard />;

  const checkinUrl = ev.checkinToken ? absUrl(`/q/e/${ev.checkinToken}`) : '';
  const participantIds = new Set(participants.map((p) => p.memberId));
  const addableMembers = allMembers.filter((m) => !participantIds.has(m.id));
  const prescribedCount = participants.filter((p) => p.activePrescriptionId !== null).length;

  return (
    <div className="space-y-5">
      <PageHeader
        title={ev.title}
        subtitle={`${formatDateTimeJst(ev.startAt)} / ${ev.venue ?? '会場未定'} ・ 出席 ${ev.attendedCount} / 定員 ${ev.capacity}`}
        backTo={
          <Link
            to={ev.type === 'personal' ? '/t/personal' : '/t/events'}
            className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-700 hover:text-slate-900"
          >
            <ArrowLeft className="h-4 w-4" />
            {ev.type === 'personal' ? 'パーソナル一覧へ' : 'イベント一覧へ'}
          </Link>
        }
        action={
          <Btn onClick={() => setShowQr(true)}>
            <QrCode className="h-4 w-4" />
            受付QRを表示
          </Btn>
        }
      />

      <ErrorBanner message={err} />

      {/* タブ切り替え（イベント内で編集・参加者・進捗確認が完結） */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['participants', `参加者 (${participants.length})`],
            ['progress', `チェックリスト進捗`],
            ['risk', 'リスク別グループ'],
            ['broadcast', '復習メニュー・用紙'],
            ['edit', 'イベント情報編集'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => {
              setTab(k);
              setEditSaved(false);
            }}
            className={`min-h-12 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
              tab === k
                ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm'
                : 'bg-white/85 text-slate-900 hover:bg-white'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* タブ1: 参加者・ワンタップ出欠 */}
      {tab === 'participants' && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-lg font-black text-slate-900">参加者・出欠リスト</h2>
            <div className="flex flex-wrap items-center gap-2">
              {addableMembers.length > 0 && (
                <>
                  <select
                    aria-label="当日参加者を追加"
                    value={addMemberId}
                    onChange={(e) => setAddMemberId(e.target.value)}
                    className="min-h-12 rounded-2xl border border-slate-300 bg-white px-3 text-sm font-bold text-slate-900"
                  >
                    <option value="">既存顧客を追加…</option>
                    {addableMembers.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}（{m.memberCode}）
                      </option>
                    ))}
                  </select>
                  <Btn variant="secondary" disabled={!addMemberId} onClick={() => void addParticipant()}>
                    出席で追加
                  </Btn>
                </>
              )}
              <Btn onClick={() => setShowNewMember(true)}>
                <UserPlus className="h-4 w-4" />
                新規顧客を登録
              </Btn>
            </div>
          </div>

          <ul className="space-y-3">
            {participants.map((p) => (
              <li
                key={p.memberId}
                onClick={() => nav(`/t/members/${p.memberId}`)}
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/90 p-4 transition hover:border-sky-600"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      to={`/t/members/${p.memberId}`}
                      onClick={(e) => e.stopPropagation()}
                      className="text-lg font-black text-slate-900 underline decoration-slate-400"
                    >
                      {p.name}
                    </Link>
                    {p.age !== null && <span className="text-sm font-bold text-slate-700">({p.age}歳)</span>}
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-800">
                      {PARTICIPANT_STATUS_LABEL[p.status]}
                    </span>
                    {p.checklistDoneDays7 > 0 && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-extrabold text-emerald-900">
                        自主トレ {p.checklistDoneDays7}日/週
                      </span>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {p.tags.map((t) => (
                      <RiskTagBadge key={t} code={t} size="sm" />
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                  {p.status !== 'attended' ? (
                    <Btn onClick={() => void toggleStatus(p.memberId, 'attended')}>
                      <UserCheck className="h-4 w-4" />
                      出席にする
                    </Btn>
                  ) : (
                    <Btn variant="secondary" onClick={() => void toggleStatus(p.memberId, 'reserved')}>
                      出席を取り消す
                    </Btn>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </GlassCard>
      )}

      {/* タブ2: 自主トレ チェックリスト進捗 */}
      {tab === 'progress' && (
        <GlassCard className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
                <ClipboardCheck className="h-5 w-5 text-sky-700" />
                参加者の自主トレ チェックリスト進捗（直近7日間）
              </h2>
              <p className="text-sm font-bold text-slate-700">
                処方配布済み: {prescribedCount} / {participants.length} 名（紙印刷・アプリ両方に対応）
              </p>
            </div>
            <Btn variant="secondary" onClick={() => setTab('broadcast')}>
              復習メニューを配信・印刷する
            </Btn>
          </div>

          {participants.length === 0 ? (
            <p className="py-4 text-center text-sm font-bold text-slate-600">まだ参加者が登録されていません。</p>
          ) : (
            <ul className="space-y-3">
              {participants.map((p) => {
                const ratio = Math.min(100, Math.round((p.checklistDoneDays7 / 7) * 100));
                return (
                  <li key={p.memberId} className="rounded-2xl border border-slate-200 bg-white/95 p-4 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <Link to={`/t/members/${p.memberId}`} className="text-lg font-black text-slate-900 underline">
                          {p.name}
                        </Link>
                        {p.activePrescriptionTitle ? (
                          <span className="rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold text-sky-900">
                            {p.activePrescriptionTitle}
                          </span>
                        ) : (
                          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-600">
                            自主トレ未処方
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        {p.activePrescriptionId && (
                          <Link
                            to={`/print/prescriptions/${p.activePrescriptionId}`}
                            className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-extrabold text-slate-900 hover:bg-slate-50"
                          >
                            <Printer className="h-3.5 w-3.5" />
                            持ち帰り用紙(A4)
                          </Link>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-sm font-bold text-slate-800">
                      <div className="flex-1 min-w-[160px]">
                        <div className="h-3 w-full overflow-hidden rounded-full bg-slate-200">
                          <div
                            className="h-full rounded-full bg-gradient-to-r from-sky-500 to-emerald-500 transition-all"
                            style={{ width: `${ratio}%` }}
                          />
                        </div>
                      </div>
                      <span className="whitespace-nowrap font-black text-slate-900">
                        {p.checklistDoneDays7} / 7 日達成
                      </span>
                      <span className="text-xs text-slate-600">
                        最終記録: {p.checklistLastDate ?? '未記録'}
                        {p.checklistLatestPain !== null ? ` / 痛みNRS ${p.checklistLatestPain}` : ''}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </GlassCard>
      )}

      {/* タブ3: リスク・症状別グループ */}
      {tab === 'risk' && (
        <div className="space-y-4">
          <GlassCard className="bg-amber-50/90 border-amber-300">
            <p className="flex items-center gap-2 text-base font-extrabold text-amber-950">
              <ShieldAlert className="h-5 w-5 shrink-0" />
              集団体操時の指導ポイント：各グループの「避ける動き」と「代替案」を確認して声かけを行ってください。
            </p>
          </GlassCard>

          {groups.map((g) => {
            const def = g.code === 'none' ? null : findRiskTag(g.code);
            return (
              <GlassCard key={g.code} className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  {def ? (
                    <RiskTagBadge code={def.code} />
                  ) : (
                    <span className="rounded-full bg-emerald-100 px-3 py-1.5 text-sm font-extrabold text-emerald-950">
                      特記リスクなし
                    </span>
                  )}
                  <span className="text-sm font-extrabold text-slate-800">{g.members.length} 名</span>
                </div>

                {def && (
                  <div className="grid gap-3 rounded-2xl bg-white/90 p-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-black text-rose-800">やってはいけない動き</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm font-bold text-slate-900">
                        {def.avoidMoves.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="text-xs font-black text-emerald-800">代替案・声かけ</p>
                      <ul className="mt-1 list-disc space-y-0.5 pl-4 text-sm font-bold text-slate-900">
                        {def.alternatives.map((m) => (
                          <li key={m}>{m}</li>
                        ))}
                      </ul>
                    </div>
                  </div>
                )}

                {g.conflicts.length > 0 && (
                  <div className="rounded-2xl border-2 border-rose-500 bg-rose-50 p-3">
                    <p className="flex items-center gap-1.5 text-sm font-black text-rose-900">
                      <AlertOctagon className="h-4 w-4" />
                      本日の復習メニューに禁忌種目が含まれています（一括配信時は自動置換されます）
                    </p>
                    <ul className="mt-1 space-y-1 text-sm font-bold text-rose-950">
                      {g.conflicts.map((c) => (
                        <li key={c.exerciseId}>
                          × {c.exerciseName} → 代替: {c.alternativeName ?? '除外'}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                <div className="flex flex-wrap gap-2">
                  {g.members.map((m) => (
                    <Link
                      key={m.memberId}
                      to={`/t/members/${m.memberId}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-extrabold text-slate-900"
                    >
                      {m.name}
                      <span className="text-xs text-slate-600">({PARTICIPANT_STATUS_LABEL[m.status]})</span>
                    </Link>
                  ))}
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* タブ4: 復習メニュー一括配信 */}
      {tab === 'broadcast' && (
        <GlassCard className="space-y-4">
          <h2 className="text-lg font-black text-slate-900">本日の復習自主トレメニュー 一括配信</h2>
          <div>
            <label htmlFor="menu-title" className="mb-1 block text-sm font-extrabold text-slate-800">
              メニュー名
            </label>
            <input
              id="menu-title"
              value={menuTitle}
              onChange={(e) => setMenuTitle(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
          </div>

          <div>
            <p className="mb-2 text-sm font-extrabold text-slate-800">含める体操を選択（禁忌は参加者ごとに自動置換）</p>
            <div className="grid gap-2 sm:grid-cols-2">
              {exercises.map((ex) => {
                const checked = selectedExIds.includes(ex.id);
                return (
                  <label
                    key={ex.id}
                    className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border p-3 ${
                      checked ? 'border-sky-600 bg-sky-50/40' : 'border-slate-200 bg-white/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedExIds((prev) =>
                          prev.includes(ex.id) ? prev.filter((x) => x !== ex.id) : [...prev, ex.id],
                        )
                      }
                      className="mt-1 h-5 w-5 accent-sky-600"
                    />
                    <div>
                      <p className="text-sm font-black text-slate-900">{ex.name}</p>
                      {ex.contraindicatedTags.length > 0 && (
                        <p className="text-xs font-bold text-rose-800">
                          注意タグ: {ex.contraindicatedTags.map((t) => findRiskTag(t)?.label ?? t).join('・')}
                        </p>
                      )}
                    </div>
                  </label>
                );
              })}
            </div>
          </div>

          <Btn disabled={busy || selectedExIds.length === 0} onClick={() => void saveReviewMenuAndPreview()}>
            メニューを保存して配信プレビューを確認
          </Btn>

          {preview && (
            <div className="space-y-3 rounded-2xl border border-slate-300 bg-white p-4">
              <h3 className="text-base font-black text-slate-900">配信プレビュー（出席者 {preview.members.length} 名）</h3>
              <ul className="space-y-2">
                {preview.members.map((m) => (
                  <li key={m.memberId} className="rounded-xl bg-slate-50 p-3 text-sm">
                    <p className="font-black text-slate-900">{m.name}</p>
                    <ul className="mt-1 space-y-0.5 font-bold text-slate-700">
                      {m.items.map((it) => (
                        <li key={it.exerciseId}>
                          ・{it.exerciseName}
                          {it.replacedFrom && (
                            <span className="ml-2 rounded bg-amber-100 px-1.5 py-0.5 text-xs text-amber-950">
                              {it.replacedFrom} から安全のため自動置換
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  </li>
                ))}
              </ul>
              <Btn disabled={busy} onClick={() => void executeBroadcast()}>
                <Send className="h-4 w-4" />
                出席者全員へ一括配信する
              </Btn>
            </div>
          )}

          {broadcastResult && (
            <div className="flex items-center gap-2 rounded-2xl bg-emerald-100 p-4 text-base font-black text-emerald-950">
              <CheckCircle2 className="h-5 w-5" />
              <span>{broadcastResult}</span>
            </div>
          )}
        </GlassCard>
      )}

      {/* タブ5: イベント情報編集（イベント詳細内で完結） */}
      {tab === 'edit' && (
        <GlassCard>
          <form onSubmit={(e) => void saveEventInfo(e)} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
                <Pencil className="h-5 w-5 text-sky-700" />
                イベント情報の編集
              </h2>
              <EventStatusBadge status={ev.status} />
            </div>

            <div>
              <label htmlFor="ed-ev-title" className="mb-1 block text-sm font-extrabold text-slate-800">
                イベント名（必須）
              </label>
              <input
                id="ed-ev-title"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>

            <div className="space-y-2.5">
              <div className="min-w-0">
                <label htmlFor="ed-ev-date" className="mb-1 block text-xs font-extrabold text-slate-800">
                  開催日
                </label>
                <input
                  id="ed-ev-date"
                  type="date"
                  required
                  value={editDate}
                  onChange={(e) => setEditDate(e.target.value)}
                  className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <TimeSelect10Min
                  id="ed-ev-start"
                  label="開始（10分単位）"
                  value={editStartTime}
                  onChange={setEditStartTime}
                />
                <TimeSelect10Min
                  id="ed-ev-end"
                  label="終了（10分単位）"
                  value={editEndTime}
                  onChange={setEditEndTime}
                />
              </div>
            </div>

            <VenueInputField id="ed-ev-venue" value={editVenue} onChange={setEditVenue} pastVenues={pastVenues} />

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="min-w-0">
                <label htmlFor="ed-ev-cap" className="mb-1 block text-xs font-extrabold text-slate-800">
                  定員
                </label>
                <input
                  id="ed-ev-cap"
                  type="number"
                  min={1}
                  max={500}
                  value={editCapacity}
                  onChange={(e) => setEditCapacity(Number(e.target.value))}
                  className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
                />
              </div>
              <div className="flex items-end">
                <label className="flex min-h-11 w-full cursor-pointer items-center gap-2 rounded-2xl border border-slate-300 bg-white px-3 py-2 text-sm font-extrabold text-slate-900">
                  <input
                    type="checkbox"
                    checked={editCancelled}
                    onChange={(e) => setEditCancelled(e.target.checked)}
                    className="h-5 w-5 accent-rose-600"
                  />
                  <span>このイベントを中止にする</span>
                </label>
              </div>
            </div>

            <div>
              <label htmlFor="ed-ev-desc" className="mb-1 block text-xs font-extrabold text-slate-800">
                内容メモ
              </label>
              <textarea
                id="ed-ev-desc"
                rows={3}
                value={editDesc}
                onChange={(e) => setEditDesc(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>

            <FlyerImagePicker
              previewUrl={ev.hasFlyer ? `/api/events/${ev.id}/flyer?v=${flyerVersion}` : null}
              onSelectFile={(f) => void onUploadFlyer(f)}
              onRemove={() => void onDeleteFlyer()}
            />

            <p className="text-xs font-bold text-slate-600">
              ※状態は開始時間までは「予定」、開催時間内は「実施中」、終了時間以降は「完了」に自動で切り替わります。
            </p>

            <Btn type="submit" disabled={busy} className="w-full">
              {busy ? '保存中…' : 'イベント情報を保存する'}
            </Btn>

            {editSaved && (
              <p className="rounded-2xl bg-emerald-100 p-3 text-center text-sm font-black text-emerald-950">
                イベント情報を保存しました！
              </p>
            )}
          </form>
        </GlassCard>
      )}

      {/* 受付キオスクQRモーダル */}
      <Modal open={showQr} title="会場受付用 QRコード" onClose={() => setShowQr(false)}>
        <p className="mt-2 text-sm font-bold text-slate-700">{ev.title}</p>
        <div className="my-5 flex justify-center rounded-3xl border-2 border-slate-200 bg-white p-5">
          <QRCodeSVG value={checkinUrl} size={240} level="M" />
        </div>
        <div className="mt-4 rounded-2xl bg-slate-100 p-2.5 text-xs font-bold break-all text-slate-700">
          <a href={checkinUrl} target="_blank" rel="noreferrer" className="underline">
            {checkinUrl}
          </a>
        </div>
      </Modal>

      <Modal open={showNewMember} title="新規顧客を登録して出席追加" onClose={() => setShowNewMember(false)}>
        <form onSubmit={(e) => void createAndAddMember(e)} className="mt-4 space-y-3 text-left">
          <div>
            <label htmlFor="ev-new-name" className="mb-1 block text-sm font-extrabold text-slate-800">
              お名前（必須）
            </label>
            <input
              id="ev-new-name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="山田 花子"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
          </div>
          <div>
            <label htmlFor="ev-new-birth" className="mb-1 block text-sm font-extrabold text-slate-800">
              生年月日
            </label>
            <input
              id="ev-new-birth"
              type="date"
              required
              value={newBirth}
              onChange={(e) => setNewBirth(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
          </div>
          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? '登録中…' : '登録して出席にする'}
          </Btn>
        </form>
      </Modal>
    </div>
  );
}
