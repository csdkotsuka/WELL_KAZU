import { CalendarPlus, Camera, MapPin, Pencil, Receipt, UserPlus } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import {
  calculatePersonalFee,
  computeDurationMinutes,
  DEFAULT_APP_SETTINGS,
  formatYen,
  roundTo10Min,
} from '../../../shared/constants';
import type { AppSettings, EventSummary, MemberListItem } from '../../../shared/types';
import { EventStatusBadge, TimeSelect10Min, VenueInputField } from '../../components/EventFormFields';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

function toJstParts(iso: string): { date: string; time: string } {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}

export function PersonalPage() {
  const [sessions, setSessions] = useState<EventSummary[]>([]);
  const [members, setMembers] = useState<MemberListItem[]>([]);
  const [pastVenues, setPastVenues] = useState<string[]>([]);
  const [hourlyRate, setHourlyRate] = useState<number>(DEFAULT_APP_SETTINGS.personalHourlyRate);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  // 予約作成/編集モーダル
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('パーソナル指導');
  const [memberId, setMemberId] = useState('');
  const [venue, setVenue] = useState('WELL_KAZU スタジオ');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('14:00');
  const [endTime, setEndTime] = useState('15:00');
  const [fee, setFee] = useState<string>(String(DEFAULT_APP_SETTINGS.personalHourlyRate));
  const [feeManuallyEdited, setFeeManuallyEdited] = useState(false);
  const [description, setDescription] = useState('');

  // 新規顧客クイック登録モーダル
  const [memberModalOpen, setMemberModalOpen] = useState(false);
  const [newName, setNewName] = useState('');
  const [newBirth, setNewBirth] = useState('');
  const [newGender, setNewGender] = useState('女性');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [evs, mems, venues, settings] = await Promise.all([
        api.get<EventSummary[]>('/events?type=personal'),
        api.get<MemberListItem[]>('/members'),
        api.get<string[]>('/events/venues').catch(() => [] as string[]),
        api.get<AppSettings>('/settings').catch(() => null),
      ]);
      setSessions(evs);
      setMembers(mems);
      setPastVenues(venues);
      if (settings) setHourlyRate(settings.personalHourlyRate);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  // 時間・時間単価が変わったら自動で料金を計算（手動上書きしていない場合）
  useEffect(() => {
    if (!modalOpen || feeManuallyEdited) return;
    const startIso = `${date}T${startTime}:00+09:00`;
    const endIso = `${date}T${endTime}:00+09:00`;
    setFee(String(calculatePersonalFee(startIso, endIso, hourlyRate)));
  }, [modalOpen, date, startTime, endTime, hourlyRate, feeManuallyEdited]);

  function openNew() {
    const today = new Date().toISOString().slice(0, 10);
    setEditingId(null);
    setTitle('パーソナルトレーニング');
    setMemberId(members[0]?.id ?? '');
    setVenue('WELL_KAZU スタジオ');
    setDate(today);
    setStartTime('14:00');
    setEndTime('15:00');
    setFeeManuallyEdited(false);
    setFee(String(calculatePersonalFee(`${today}T14:00:00+09:00`, `${today}T15:00:00+09:00`, hourlyRate)));
    setDescription('');
    setModalOpen(true);
  }

  function openEdit(ev: EventSummary) {
    const s = toJstParts(ev.startAt);
    const e = toJstParts(ev.endAt);
    setEditingId(ev.id);
    setTitle(ev.title);
    setMemberId('');
    setVenue(ev.venue ?? '');
    setDate(s.date);
    setStartTime(roundTo10Min(s.time));
    setEndTime(roundTo10Min(e.time));
    setFeeManuallyEdited(true);
    setFee(String(ev.fee > 0 ? ev.fee : calculatePersonalFee(ev.startAt, ev.endAt, hourlyRate)));
    setDescription(ev.description ?? '');
    setModalOpen(true);
  }

  async function onSubmitSession(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const startAt = new Date(`${date}T${startTime}:00+09:00`).toISOString();
      const endAt = new Date(`${date}T${endTime}:00+09:00`).toISOString();
      const feeNum = Math.max(0, Math.round(Number(fee) || 0));
      const payload = {
        type: 'personal' as const,
        title,
        venue,
        startAt,
        endAt,
        capacity: 1,
        fee: feeNum,
        ...(!editingId && memberId ? { memberId } : {}),
        description,
      };
      if (editingId) {
        await api.patch(`/events/${editingId}`, payload);
      } else {
        await api.post<{ id: string }>('/events', payload);
      }
      setModalOpen(false);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onQuickCreateMember(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const created = await api.post<{ id: string }>('/members', {
        name: newName,
        birthDate: newBirth,
        gender: newGender,
      });
      setMemberModalOpen(false);
      setNewName('');
      await load();
      setMemberId(created.id);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '顧客登録に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  const durationMins = computeDurationMinutes(`${date}T${startTime}:00+09:00`, `${date}T${endTime}:00+09:00`);

  return (
    <div className="space-y-5">
      <PageHeader
        title="パーソナルトレーニング"
        subtitle={`個別指導の予定管理・領収書（設定単価：${formatYen(hourlyRate)}/時間）`}
        action={
          <div className="flex flex-wrap gap-2">
            <Btn variant="secondary" onClick={() => setMemberModalOpen(true)}>
              <UserPlus className="h-4 w-4" />
              新規顧客を登録
            </Btn>
            <Btn onClick={openNew}>
              <CalendarPlus className="h-4 w-4" />
              パーソナル予約を追加
            </Btn>
          </div>
        }
      />

      <ErrorBanner message={err} />

      {loading ? (
        <LoadingCard />
      ) : sessions.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <p className="text-lg font-black text-slate-900">パーソナルトレーニングの予定がまだありません</p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {sessions.map((ev) => {
            const displayFee = ev.fee > 0 ? ev.fee : calculatePersonalFee(ev.startAt, ev.endAt, hourlyRate);
            return (
              <GlassCard key={ev.id} className="flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-violet-100 px-3 py-1 text-xs font-extrabold text-violet-950">
                        {formatDateTimeJst(ev.startAt)}
                      </span>
                      <EventStatusBadge status={ev.status} />
                    </div>
                    <button
                      type="button"
                      onClick={() => openEdit(ev)}
                      aria-label={`${ev.title} を編集`}
                      className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-800"
                    >
                      <Pencil className="h-3.5 w-3.5" />
                      編集
                    </button>
                  </div>
                  <h2 className="text-xl font-black text-slate-900">{ev.title}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    {ev.primaryMemberName && (
                      <span className="inline-block rounded-full bg-sky-100 px-3 py-0.5 text-xs font-extrabold text-sky-900">
                        顧客: {ev.primaryMemberName}
                      </span>
                    )}
                    <span className="inline-block rounded-full bg-amber-100 px-3 py-0.5 text-xs font-black text-amber-950">
                      料金: {displayFee > 0 ? formatYen(displayFee) : '無料'}
                    </span>
                  </div>
                  {ev.venue && (
                    <p className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                      <MapPin className="h-4 w-4 shrink-0" />
                      {ev.venue}
                    </p>
                  )}
                  {ev.description && <p className="text-sm font-bold text-slate-700">{ev.description}</p>}
                </div>
                <div className="space-y-2 pt-1">
                  {ev.primaryMemberId && (
                    <Link to={`/t/members/${ev.primaryMemberId}/posture/new?eventId=${ev.id}`} className="block">
                      <Btn className="w-full">
                        <Camera className="h-4 w-4" />
                        画像の姿勢分析を行う
                      </Btn>
                    </Link>
                  )}
                  <div className="flex gap-2">
                    <Link to={`/t/events/${ev.id}?from=personal`} className="block flex-1">
                      <Btn variant="secondary" className="w-full">
                        カルテ・詳細へ
                      </Btn>
                    </Link>
                    {ev.primaryMemberId && displayFee > 0 && (
                      <Link
                        to={`/print/receipts/${ev.id}?memberId=${ev.primaryMemberId}`}
                        className="inline-flex min-h-12 items-center justify-center gap-1 rounded-2xl border border-slate-300 bg-white px-3.5 text-sm font-extrabold text-slate-900 hover:bg-slate-50"
                      >
                        <Receipt className="h-4 w-4 text-orange-700" />
                        領収書
                      </Link>
                    )}
                  </div>
                </div>
              </GlassCard>
            );
          })}
        </div>
      )}

      {/* パーソナル作成・編集モーダル */}
      <Modal
        open={modalOpen}
        title={editingId ? 'パーソナル予約を編集' : '新しいパーソナル予約'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void onSubmitSession(e)} className="mt-4 space-y-3 text-left">
          <p className="rounded-2xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-950">
            ※パーソナルトレーニングは管理者と対象のご本人のみに表示されます（他の顧客には非表示）。
          </p>
          {!editingId && (
            <div>
              <label htmlFor="pt-member" className="mb-1 block text-sm font-extrabold text-slate-800">
                対象顧客
              </label>
              <select
                id="pt-member"
                value={memberId}
                onChange={(e) => {
                  const id = e.target.value;
                  setMemberId(id);
                  const m = members.find((x) => x.id === id);
                  if (m) setTitle(`パーソナル指導（${m.name} 様）`);
                }}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3 text-base font-bold text-slate-900"
              >
                <option value="">あとで選ぶ</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name}（{m.memberCode}）
                  </option>
                ))}
              </select>
            </div>
          )}
          <div>
            <label htmlFor="pt-title" className="mb-1 block text-sm font-extrabold text-slate-800">
              タイトル
            </label>
            <input
              id="pt-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
          </div>
          <div className="space-y-3">
            <div className="min-w-0">
              <label htmlFor="pt-date" className="mb-1 block text-xs font-extrabold text-slate-800">
                日付
              </label>
              <input
                id="pt-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TimeSelect10Min id="pt-start" label="開始時間" value={startTime} onChange={setStartTime} />
              <TimeSelect10Min id="pt-end" label="終了時間" value={endTime} onChange={setEndTime} />
            </div>
          </div>

          <div className="min-w-0">
            <label htmlFor="pt-fee" className="mb-1 block text-xs font-extrabold text-slate-800">
              料金（円・設定単価から自動計算）
            </label>
            <input
              id="pt-fee"
              type="number"
              inputMode="numeric"
              min={0}
              max={1000000}
              step={100}
              value={fee}
              onChange={(e) => {
                setFee(e.target.value);
                setFeeManuallyEdited(true);
              }}
              className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
            />
            <p className="mt-1 text-xs font-bold text-slate-600">
              設定単価 {formatYen(hourlyRate)}/時間 × {durationMins}分
              {feeManuallyEdited && (
                <button
                  type="button"
                  onClick={() => setFeeManuallyEdited(false)}
                  className="ml-2 text-orange-800 underline"
                >
                  自動計算に戻す
                </button>
              )}
            </p>
          </div>

          <VenueInputField id="pt-venue" value={venue} onChange={setVenue} pastVenues={pastVenues} />
          <div>
            <label htmlFor="pt-desc" className="mb-1 block text-xs font-extrabold text-slate-800">
              メモ
            </label>
            <input
              id="pt-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="膝の評価と自主トレ見直し"
              className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
            />
          </div>
          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? '保存中…' : editingId ? '変更を保存' : '予約を作成'}
          </Btn>
        </form>
      </Modal>

      {/* 新規顧客クイック登録モーダル */}
      <Modal open={memberModalOpen} title="新規顧客を登録" onClose={() => setMemberModalOpen(false)}>
        <form onSubmit={(e) => void onQuickCreateMember(e)} className="mt-4 space-y-3 text-left">
          <div>
            <label htmlFor="qm-name" className="mb-1 block text-sm font-extrabold text-slate-800">
              お名前（必須）
            </label>
            <input
              id="qm-name"
              required
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="山田 花子"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label htmlFor="qm-birth" className="mb-1 block text-xs font-extrabold text-slate-800">
                生年月日（任意）
              </label>
              <input
                id="qm-birth"
                type="date"
                value={newBirth}
                onChange={(e) => setNewBirth(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="qm-gender" className="mb-1 block text-xs font-extrabold text-slate-800">
                性別
              </label>
              <select
                id="qm-gender"
                value={newGender}
                onChange={(e) => setNewGender(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              >
                <option value="女性">女性</option>
                <option value="男性">男性</option>
                <option value="その他">その他</option>
              </select>
            </div>
          </div>
          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? '登録中…' : '顧客を登録する'}
          </Btn>
        </form>
      </Modal>
    </div>
  );
}
