import { AlertOctagon, ArrowLeft, Camera, CheckCircle2, QrCode, Send, ShieldAlert, UserCheck, UserPlus } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { findRiskTag, PARTICIPANT_STATUS_LABEL } from '../../../shared/constants';
import type {
  BroadcastPreviewItem,
  EventDetail,
  Exercise,
  MemberListItem,
  Participant,
  ParticipantStatus,
  RiskGroup,
} from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal, PageHeader, RiskTagBadge } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { absUrl, formatDateTimeJst } from '../../lib/format';

export function EventDetailPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [ev, setEv] = useState<EventDetail | null>(null);
  const [participants, setParticipants] = useState<Participant[]>([]);
  const [groups, setGroups] = useState<RiskGroup[]>([]);
  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [allMembers, setAllMembers] = useState<MemberListItem[]>([]);
  const [tab, setTab] = useState<'participants' | 'risk' | 'posture' | 'broadcast'>('participants');
  const [showQr, setShowQr] = useState(false);
  const [addMemberId, setAddMemberId] = useState('');
  const [showNewMember, setShowNewMember] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBirth, setNewBirth] = useState('1955-01-01');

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
      const [detail, parts, grps, exs, mems] = await Promise.all([
        api.get<EventDetail>(`/events/${id}`),
        api.get<Participant[]>(`/events/${id}/participants`),
        api.get<RiskGroup[]>(`/events/${id}/risk-groups`),
        api.get<Exercise[]>('/exercises'),
        api.get<MemberListItem[]>('/members'),
      ]);
      setEv(detail);
      setParticipants(parts);
      setGroups(grps);
      setExercises(exs);
      setAllMembers(mems);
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

      {/* タブ */}
      <div className="flex flex-wrap gap-2">
        {(
          [
            ['participants', `参加者 (${participants.length})`],
            ['risk', 'リスク別グループ'],
            ['posture', '姿勢Before/After'],
            ['broadcast', '復習メニュー配信'],
          ] as const
        ).map(([k, label]) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`min-h-12 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
              tab === k ? 'bg-slate-900 text-white' : 'bg-white/85 text-slate-900'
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
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white/90 p-4 transition hover:border-slate-900"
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

      {/* タブ2: リスク・症状別グループ */}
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

      {/* タブ3: 姿勢 Before/After */}
      {tab === 'posture' && (
        <GlassCard className="space-y-4">
          <h2 className="text-lg font-black text-slate-900">イベント前後の姿勢撮影（Before / After）</h2>
          <p className="text-sm font-bold text-slate-700">
            撮影したい参加者を選ぶと、このイベントに紐づけて Before / After の姿勢撮影と即時比較レポートを作成できます。
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {participants.map((p) => (
              <li key={p.memberId} className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white/90 p-3.5">
                <div>
                  <p className="text-base font-black text-slate-900">{p.name}</p>
                  <p className="text-xs font-bold text-slate-600">{PARTICIPANT_STATUS_LABEL[p.status]}</p>
                </div>
                <Link to={`/t/members/${p.memberId}/posture/new?eventId=${ev.id}`}>
                  <Btn variant="secondary">
                    <Camera className="h-4 w-4" />
                    撮影・比較
                  </Btn>
                </Link>
              </li>
            ))}
          </ul>
        </GlassCard>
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
                      checked ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white/60'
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
                      className="mt-1 h-5 w-5 accent-slate-900"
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

      {/* 受付キオスクQRモーダル（T-05） */}
      <Modal open={showQr} title="会場受付用 QRコード" onClose={() => setShowQr(false)}>
        <p className="mt-2 text-sm font-bold text-slate-700">{ev.title}</p>
        <div className="my-5 flex justify-center rounded-3xl border-2 border-slate-200 bg-white p-5">
          <QRCodeSVG value={checkinUrl} size={240} level="M" />
        </div>
        <p className="text-sm font-bold text-slate-700">
          参加者のスマホカメラで読み取ると、初回はID発行、2回目以降は自動ログイン＋出席登録ができます。
        </p>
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
