import { CalendarDays, CalendarPlus, List, Lock, MapPin, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { calculatePersonalFee, computeDurationMinutes, DEFAULT_APP_SETTINGS, formatYen } from '../../../shared/constants';
import type { AppSettings, EventSummary, EventType, MemberListItem } from '../../../shared/types';
import { EventCalendarView } from '../../components/EventCalendarView';
import {
  EventStatusBadge,
  FlyerImagePicker,
  FlyerModal,
  TimeSelect10Min,
  uploadEventFlyer,
  VenueInputField,
} from '../../components/EventFormFields';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { adminMemberDisplayName, formatDateTimeJst } from '../../lib/format';

export function EventsPage() {
  const nav = useNavigate();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [members, setMembers] = useState<MemberListItem[]>([]);
  const [pastVenues, setPastVenues] = useState<string[]>([]);
  const [hourlyRate, setHourlyRate] = useState<number>(DEFAULT_APP_SETTINGS.personalHourlyRate);
  const [tab, setTab] = useState<'list' | 'calendar'>('list');
  const [typeFilter, setTypeFilter] = useState<'all' | 'group' | 'personal'>('all');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [flyerModal, setFlyerModal] = useState<{ title: string; url: string } | null>(null);

  // 新規作成モーダル
  const [modalOpen, setModalOpen] = useState(false);
  const [evType, setEvType] = useState<EventType>('group');
  const [memberId, setMemberId] = useState('');
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [capacity, setCapacity] = useState(20);
  const [fee, setFee] = useState<string>('500');
  const [feeManuallyEdited, setFeeManuallyEdited] = useState(false);
  const [description, setDescription] = useState('');
  const [flyerFile, setFlyerFile] = useState<File | null>(null);
  const [flyerPreview, setFlyerPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [evs, mems, venues, settings] = await Promise.all([
        api.get<EventSummary[]>('/events'),
        api.get<MemberListItem[]>('/members').catch(() => [] as MemberListItem[]),
        api.get<string[]>('/events/venues').catch(() => [] as string[]),
        api.get<AppSettings>('/settings').catch(() => null),
      ]);
      setEvents(evs);
      setMembers(mems);
      setPastVenues(venues);
      if (settings) setHourlyRate(settings.personalHourlyRate);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  const syncWithGoogle = useCallback(async () => {
    try {
      const res = await api.post<{ pulled: number; pushed: number; configured: boolean }>('/events/sync-calendar');
      if (res.configured && (res.pulled > 0 || res.pushed > 0)) {
        await load();
      }
    } catch {
      // 同期エラー時は既存のDBデータ表示を維持
    }
  }, [load]);

  useEffect(() => {
    void load().then(() => syncWithGoogle());
  }, [load, syncWithGoogle]);

  useEffect(() => {
    return () => {
      if (flyerPreview) URL.revokeObjectURL(flyerPreview);
    };
  }, [flyerPreview]);

  // パーソナル選択時に日時・時間単価が変わったら自動で料金を再計算（手動変更していない場合）
  useEffect(() => {
    if (!modalOpen || evType !== 'personal' || feeManuallyEdited) return;
    const startIso = `${date}T${startTime}:00+09:00`;
    const endIso = `${date}T${endTime}:00+09:00`;
    setFee(String(calculatePersonalFee(startIso, endIso, hourlyRate)));
  }, [modalOpen, evType, date, startTime, endTime, hourlyRate, feeManuallyEdited]);

  function openNew(initialType: EventType = 'group') {
    const today = new Date().toISOString().slice(0, 10);
    setEvType(initialType);
    setDate(today);
    setFeeManuallyEdited(false);
    setDescription('');
    setFlyerFile(null);
    setFlyerPreview(null);
    if (initialType === 'personal') {
      const firstMember = members[0];
      setMemberId(firstMember?.id ?? '');
      setTitle(firstMember ? `パーソナルトレーニング（${firstMember.name} 様）` : 'パーソナルトレーニング');
      setVenue('WELL_KAZU スタジオ');
      setStartTime('14:00');
      setEndTime('15:00');
      setCapacity(1);
      setFee(String(calculatePersonalFee(`${today}T14:00:00+09:00`, `${today}T15:00:00+09:00`, hourlyRate)));
    } else {
      setMemberId('');
      setTitle('');
      setVenue(pastVenues[0] ?? '松山市 みどり公民館 2F ホール');
      setStartTime('10:00');
      setEndTime('11:30');
      setCapacity(20);
      setFee('500');
    }
    setModalOpen(true);
  }

  function switchModalType(next: EventType) {
    setEvType(next);
    setFeeManuallyEdited(false);
    if (next === 'personal') {
      const target = members.find((m) => m.id === memberId) ?? members[0];
      setMemberId(target?.id ?? '');
      if (!title.trim()) {
        setTitle(target ? `パーソナルトレーニング（${target.name} 様）` : 'パーソナルトレーニング');
      }
      setStartTime('14:00');
      setEndTime('15:00');
      setCapacity(1);
      setFee(String(calculatePersonalFee(`${date}T14:00:00+09:00`, `${date}T15:00:00+09:00`, hourlyRate)));
    } else {
      setMemberId('');
      if (title.startsWith('パーソナルトレーニング')) setTitle('');
      setStartTime('10:00');
      setEndTime('11:30');
      setCapacity(20);
      setFee('500');
    }
  }

  function handleSelectFlyer(file: File) {
    if (flyerPreview) URL.revokeObjectURL(flyerPreview);
    setFlyerFile(file);
    setFlyerPreview(URL.createObjectURL(file));
  }

  function handleRemoveFlyer() {
    if (flyerPreview) URL.revokeObjectURL(flyerPreview);
    setFlyerFile(null);
    setFlyerPreview(null);
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const startAt = new Date(`${date}T${startTime}:00+09:00`).toISOString();
      const endAt = new Date(`${date}T${endTime}:00+09:00`).toISOString();
      const feeNum = Math.max(0, Math.round(Number(fee) || 0));
      const payload = {
        type: evType,
        title: title.trim(),
        venue,
        startAt,
        endAt,
        capacity: evType === 'personal' ? 1 : capacity,
        fee: feeNum,
        ...(evType === 'personal' && memberId ? { memberId } : {}),
        description,
      };
      const created = await api.post<{ id: string }>('/events', payload);
      if (evType === 'group' && flyerFile) {
        await uploadEventFlyer(created.id, flyerFile);
      }
      setModalOpen(false);
      handleRemoveFlyer();
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  const filteredEvents = events.filter((ev) => (typeFilter === 'all' ? true : ev.type === typeFilter));
  const durationMins = computeDurationMinutes(`${date}T${startTime}:00+09:00`, `${date}T${endTime}:00+09:00`);

  return (
    <div className="space-y-5">
      <PageHeader
        title="イベント・予定管理"
        subtitle="集団体操とパーソナルトレーニングの予定・参加費・カレンダー管理"
        action={
          <div className="flex flex-wrap gap-2">
            <Btn variant="secondary" onClick={() => openNew('personal')}>
              <CalendarPlus className="h-4 w-4" />
              パーソナル追加
            </Btn>
            <Btn onClick={() => openNew('group')}>
              <CalendarPlus className="h-4 w-4" />
              体操イベントを追加
            </Btn>
          </div>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setTab('list')}
            className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
              tab === 'list' ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm' : 'bg-white/85 text-slate-900'
            }`}
          >
            <List className="h-4 w-4" />
            一覧表示
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('calendar');
              void syncWithGoogle();
            }}
            className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
              tab === 'calendar' ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm' : 'bg-white/85 text-slate-900'
            }`}
          >
            <CalendarDays className="h-4 w-4" />
            カレンダー表示
          </button>
        </div>

        {/* 種別フィルタ */}
        <div className="inline-flex rounded-2xl border border-slate-200 bg-white/85 p-1">
          {(
            [
              ['all', 'すべて'],
              ['group', '集団体操'],
              ['personal', 'パーソナル'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setTypeFilter(k)}
              className={`min-h-10 rounded-xl px-3.5 py-1.5 text-sm font-extrabold transition ${
                typeFilter === k ? 'bg-slate-900 text-white shadow-2xs' : 'text-slate-700 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <ErrorBanner message={err} />

      {loading ? (
        <LoadingCard />
      ) : tab === 'calendar' ? (
        <EventCalendarView
          events={filteredEvents}
          onSelectEvent={(ev) => nav(`/t/events/${ev.id}${ev.type === 'personal' ? '?from=personal' : ''}`)}
          renderAction={(ev) => (
            <Link to={`/t/events/${ev.id}${ev.type === 'personal' ? '?from=personal' : ''}`} className="block pt-1">
              <Btn className="w-full">
                {ev.type === 'personal' ? 'パーソナル詳細・編集・領収書' : '詳細・編集・QR受付'}
              </Btn>
            </Link>
          )}
        />
      ) : filteredEvents.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <p className="text-lg font-black text-slate-900">該当するイベントがありません</p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredEvents.map((ev) => {
            const isPersonal = ev.type === 'personal';
            return (
              <GlassCard key={ev.id} className="flex flex-col justify-between space-y-3">
                <div className="space-y-2">
                  {ev.hasFlyer && (
                    <button
                      type="button"
                      onClick={() => setFlyerModal({ title: ev.title, url: `/api/events/${ev.id}/flyer` })}
                      className="block w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
                    >
                      <img
                        src={`/api/events/${ev.id}/flyer`}
                        alt={`${ev.title} フライヤー`}
                        className="h-40 w-full object-cover"
                      />
                    </button>
                  )}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold ${
                          isPersonal ? 'bg-violet-100 text-violet-950' : 'bg-sky-100 text-sky-950'
                        }`}
                      >
                        {isPersonal && <Lock className="h-3 w-3" />}
                        {isPersonal ? 'パーソナル' : '集団体操'}
                      </span>
                      <span className="inline-block rounded-full bg-slate-100 px-3 py-1 text-xs font-extrabold text-slate-800">
                        {formatDateTimeJst(ev.startAt)}
                      </span>
                    </div>
                    <EventStatusBadge status={ev.status} />
                  </div>
                  <h2 className="text-xl font-black text-slate-900">{ev.title}</h2>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-100 px-3 py-0.5 text-sm font-black text-amber-950">
                      {isPersonal ? '料金' : '参加費'}：{ev.fee > 0 ? formatYen(ev.fee) : '無料'}
                    </span>
                    {isPersonal && ev.primaryMemberName && (
                      <span className="rounded-full bg-violet-100 px-3 py-0.5 text-xs font-extrabold text-violet-950">
                        対象：{ev.primaryMemberName} 様
                      </span>
                    )}
                  </div>
                  {ev.venue && (
                    <p className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                      <MapPin className="h-4 w-4 shrink-0" />
                      {ev.venue}
                    </p>
                  )}
                  {!isPersonal && (
                    <p className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                      <Users className="h-4 w-4 shrink-0" />
                      出席 {ev.attendedCount} 名 / 予約 {ev.reservedCount} 名（定員 {ev.capacity}）
                    </p>
                  )}
                </div>
                <Link to={`/t/events/${ev.id}${isPersonal ? '?from=personal' : ''}`} className="block pt-1">
                  <Btn className="w-full">
                    {isPersonal ? '詳細・カルテ・領収書' : '詳細・顧客登録・QR受付'}
                  </Btn>
                </Link>
              </GlassCard>
            );
          })}
        </div>
      )}

      <Modal
        open={modalOpen}
        title={evType === 'personal' ? '新しいパーソナルトレーニング' : '新しい集団体操イベント'}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3 text-left">
          {/* 種別切替 */}
          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1">
            <button
              type="button"
              onClick={() => switchModalType('group')}
              className={`min-h-11 rounded-xl text-sm font-black transition ${
                evType === 'group' ? 'bg-slate-900 text-white shadow-xs' : 'text-slate-700'
              }`}
            >
              集団体操（公開）
            </button>
            <button
              type="button"
              onClick={() => switchModalType('personal')}
              className={`min-h-11 rounded-xl text-sm font-black transition ${
                evType === 'personal' ? 'bg-violet-700 text-white shadow-xs' : 'text-slate-700'
              }`}
            >
              パーソナル（本人のみ）
            </button>
          </div>

          {evType === 'personal' && (
            <>
              <div className="rounded-2xl border border-violet-200 bg-violet-50 px-3 py-2 text-xs font-bold text-violet-950">
                ※パーソナルトレーニングは管理者と対象のご本人のみに表示され、他の顧客や公開Googleカレンダーには表示されません。
              </div>
              <div>
                <label htmlFor="ev-pt-member" className="mb-1 block text-sm font-extrabold text-slate-800">
                  対象顧客（必須）
                </label>
                <select
                  id="ev-pt-member"
                  required
                  value={memberId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setMemberId(nextId);
                    const m = members.find((x) => x.id === nextId);
                    if (m) setTitle(`パーソナルトレーニング（${m.name} 様）`);
                  }}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3 text-base font-bold text-slate-900"
                >
                  <option value="">対象顧客を選んでください</option>
                  {members.map((m) => (
                    <option key={m.id} value={m.id}>
                      {adminMemberDisplayName(m.name, m.nickname)}
                    </option>
                  ))}
                </select>
              </div>
            </>
          )}

          <div>
            <label htmlFor="ev-title" className="mb-1 block text-sm font-extrabold text-slate-800">
              {evType === 'personal' ? 'タイトル（必須）' : 'イベント名（必須）'}
            </label>
            <input
              id="ev-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={evType === 'personal' ? 'パーソナルトレーニング' : 'いきいき健康体操教室'}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
          </div>

          <div className="space-y-2.5">
            <div className="min-w-0">
              <label htmlFor="ev-date" className="mb-1 block text-xs font-extrabold text-slate-800">
                開催日
              </label>
              <input
                id="ev-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <TimeSelect10Min id="ev-start" label="開始（10分単位）" value={startTime} onChange={setStartTime} />
              <TimeSelect10Min id="ev-end" label="終了（10分単位）" value={endTime} onChange={setEndTime} />
            </div>
          </div>

          <VenueInputField id="ev-venue" value={venue} onChange={setVenue} pastVenues={pastVenues} />

          <div className={`grid gap-3 ${evType === 'group' ? 'grid-cols-2' : 'grid-cols-1'}`}>
            {evType === 'group' && (
              <div className="min-w-0">
                <label htmlFor="ev-cap" className="mb-1 block text-xs font-extrabold text-slate-800">
                  定員
                </label>
                <input
                  id="ev-cap"
                  type="number"
                  min={1}
                  max={200}
                  value={capacity}
                  onChange={(e) => setCapacity(Number(e.target.value))}
                  className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
                />
              </div>
            )}
            <div className="min-w-0">
              <label htmlFor="ev-fee" className="mb-1 block text-xs font-extrabold text-slate-800">
                {evType === 'personal' ? '料金（円・時間単価から自動計算）' : '参加費（円・0円は無料）'}
              </label>
              <input
                id="ev-fee"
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
              {evType === 'personal' && (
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
              )}
            </div>
          </div>

          <div>
            <label htmlFor="ev-desc" className="mb-1 block text-xs font-extrabold text-slate-800">
              内容メモ
            </label>
            <input
              id="ev-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder={evType === 'personal' ? '姿勢評価・個別トレーニング' : '椅子を使った転倒予防体操'}
              className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
            />
          </div>

          {evType === 'group' && (
            <FlyerImagePicker
              previewUrl={flyerPreview}
              onSelectFile={handleSelectFlyer}
              onRemove={handleRemoveFlyer}
            />
          )}

          <p className="text-xs font-bold text-slate-600">
            ※状態は開始時間までは「予定」、開催時間内は「実施中」、終了時間以降は「完了」に自動で切り替わります。
          </p>

          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? '保存中…' : evType === 'personal' ? 'パーソナル予定を作成' : 'イベントを作成'}
          </Btn>
        </form>
      </Modal>

      <FlyerModal
        open={Boolean(flyerModal)}
        title={flyerModal?.title ?? ''}
        imageUrl={flyerModal?.url ?? null}
        onClose={() => setFlyerModal(null)}
      />
    </div>
  );
}
