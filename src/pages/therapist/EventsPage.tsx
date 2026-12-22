import { CalendarDays, CalendarPlus, List, MapPin, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import type { EventSummary } from '../../../shared/types';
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
import { formatDateTimeJst } from '../../lib/format';

export function EventsPage() {
  const nav = useNavigate();
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [pastVenues, setPastVenues] = useState<string[]>([]);
  const [tab, setTab] = useState<'list' | 'calendar'>('list');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [flyerModal, setFlyerModal] = useState<{ title: string; url: string } | null>(null);

  // 新規作成モーダル
  const [modalOpen, setModalOpen] = useState(false);
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [capacity, setCapacity] = useState(20);
  const [description, setDescription] = useState('');
  const [flyerFile, setFlyerFile] = useState<File | null>(null);
  const [flyerPreview, setFlyerPreview] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const [evs, venues] = await Promise.all([
        api.get<EventSummary[]>('/events?type=group'),
        api.get<string[]>('/events/venues').catch(() => [] as string[]),
      ]);
      setEvents(evs);
      setPastVenues(venues);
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

  function openNew() {
    setTitle('');
    setVenue(pastVenues[0] ?? '松山市 みどり公民館 2F ホール');
    setDate(new Date().toISOString().slice(0, 10));
    setStartTime('10:00');
    setEndTime('11:30');
    setCapacity(20);
    setDescription('');
    setFlyerFile(null);
    setFlyerPreview(null);
    setModalOpen(true);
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
      const payload = {
        type: 'group' as const,
        title,
        venue,
        startAt: new Date(`${date}T${startTime}:00+09:00`).toISOString(),
        endAt: new Date(`${date}T${endTime}:00+09:00`).toISOString(),
        capacity,
        description,
      };
      const created = await api.post<{ id: string }>('/events', payload);
      if (flyerFile) {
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="イベント（集団体操）"
        subtitle="追加・受付QR・顧客登録・リスクグループ"
        action={
          <Btn onClick={openNew}>
            <CalendarPlus className="h-4 w-4" />
            イベントを追加
          </Btn>
        }
      />

      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
            tab === 'list' ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm' : 'bg-white/85 text-slate-900'
          }`}
        >
          <List className="h-4 w-4" />
          イベント一覧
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

      <ErrorBanner message={err} />

      {loading ? (
        <LoadingCard />
      ) : tab === 'calendar' ? (
        <EventCalendarView
          events={events}
          onSelectEvent={(ev) => nav(`/t/events/${ev.id}`)}
          renderAction={(ev) => (
            <Link to={`/t/events/${ev.id}`} className="block pt-1">
              <Btn className="w-full">詳細・編集・QR受付</Btn>
            </Link>
          )}
        />
      ) : events.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <p className="text-lg font-black text-slate-900">集団体操イベントがまだありません</p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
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
                  <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-950">
                    {formatDateTimeJst(ev.startAt)}
                  </span>
                  <EventStatusBadge status={ev.status} />
                </div>
                <h2 className="text-xl font-black text-slate-900">{ev.title}</h2>
                {ev.venue && (
                  <p className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                    <MapPin className="h-4 w-4 shrink-0" />
                    {ev.venue}
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-base font-extrabold text-slate-900">
                  <Users className="h-4 w-4 shrink-0" />
                  出席 {ev.attendedCount} 名 / 予約 {ev.reservedCount} 名（定員 {ev.capacity}）
                </p>
              </div>
              <Link to={`/t/events/${ev.id}`} className="block pt-1">
                <Btn className="w-full">詳細・顧客登録・QR受付</Btn>
              </Link>
            </GlassCard>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title="新しい集団体操イベント" onClose={() => setModalOpen(false)}>
        <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3 text-left">
          <div>
            <label htmlFor="ev-title" className="mb-1 block text-sm font-extrabold text-slate-800">
              イベント名（必須）
            </label>
            <input
              id="ev-title"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="いきいき健康体操教室"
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
              className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="ev-desc" className="mb-1 block text-xs font-extrabold text-slate-800">
              内容メモ
            </label>
            <input
              id="ev-desc"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="椅子を使った転倒予防体操"
              className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
            />
          </div>

          <FlyerImagePicker
            previewUrl={flyerPreview}
            onSelectFile={handleSelectFlyer}
            onRemove={handleRemoveFlyer}
          />

          <p className="text-xs font-bold text-slate-600">
            ※状態は開始時間までは「予定」、開催時間内は「実施中」、終了時間以降は「完了」に自動で切り替わります。
          </p>

          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? '保存中…' : 'イベントを作成'}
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
