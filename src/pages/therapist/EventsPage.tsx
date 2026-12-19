import { CalendarDays, CalendarPlus, ExternalLink, List, MapPin, Pencil, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import type { EventSummary } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

const GOOGLE_CALENDAR_EMBED_URL =
  'https://calendar.google.com/calendar/embed?src=c_98e7dfa2a2781397f4eca3de6e67f3566037a4ce0466ae362aef8c98cdaac9bc%40group.calendar.google.com&ctz=Asia%2FTokyo';

function googleCalAddUrl(ev: EventSummary): string {
  const fmt = (iso: string) => new Date(iso).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}Z$/, 'Z');
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: ev.title,
    dates: `${fmt(ev.startAt)}/${fmt(ev.endAt)}`,
    details: ev.description ?? '',
    location: ev.venue ?? '',
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function toJstParts(iso: string): { date: string; time: string } {
  const d = new Date(new Date(iso).getTime() + 9 * 3600_000);
  return { date: d.toISOString().slice(0, 10), time: d.toISOString().slice(11, 16) };
}

export function EventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [tab, setTab] = useState<'list' | 'calendar'>('list');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);

  // 追加・編集モーダル
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('松山市 みどり公民館 2F ホール');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [capacity, setCapacity] = useState(20);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setEvents(await api.get<EventSummary[]>('/events?type=group'));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  function openNew() {
    setEditingId(null);
    setTitle('');
    setVenue('松山市 みどり公民館 2F ホール');
    setDate(new Date().toISOString().slice(0, 10));
    setStartTime('10:00');
    setEndTime('11:30');
    setCapacity(20);
    setDescription('');
    setModalOpen(true);
  }

  function openEdit(ev: EventSummary) {
    const s = toJstParts(ev.startAt);
    const e = toJstParts(ev.endAt);
    setEditingId(ev.id);
    setTitle(ev.title);
    setVenue(ev.venue ?? '');
    setDate(s.date);
    setStartTime(s.time);
    setEndTime(e.time);
    setCapacity(ev.capacity);
    setDescription(ev.description ?? '');
    setModalOpen(true);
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
      if (editingId) {
        await api.patch(`/events/${editingId}`, payload);
      } else {
        await api.post('/events', payload);
      }
      setModalOpen(false);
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
        subtitle="追加・編集、受付QR・顧客登録・リスクグループ"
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
            tab === 'list' ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm' : 'bg-white/85 text-slate-900'
          }`}
        >
          <List className="h-4 w-4" />
          イベント一覧
        </button>
        <button
          type="button"
          onClick={() => setTab('calendar')}
          className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
            tab === 'calendar' ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm' : 'bg-white/85 text-slate-900'
          }`}
        >
          <CalendarDays className="h-4 w-4" />
          カレンダー表示
        </button>
      </div>

      <ErrorBanner message={err} />

      {tab === 'calendar' ? (
        <GlassCard className="space-y-3 p-3 sm:p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-sm font-bold text-slate-700">
              新規イベント追加・編集時に自動同期されます（API設定済みの場合）。
            </p>
            <Btn
              variant="secondary"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                setErr(null);
                setSyncMsg(null);
                try {
                  const res = await api.post<{ synced: number }>('/events/sync-calendar');
                  setSyncMsg(`${res.synced} 件のイベントをGoogleカレンダーへ同期しました！`);
                } catch (ex) {
                  setErr(ex instanceof ApiClientError ? ex.message : '同期に失敗しました');
                } finally {
                  setBusy(false);
                }
              }}
            >
              既存イベントを一括同期
            </Btn>
          </div>
          {syncMsg && (
            <p className="rounded-xl bg-emerald-100 p-3 text-sm font-black text-emerald-950">{syncMsg}</p>
          )}
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <iframe
              title="いきいき体操Googleカレンダー"
              src={GOOGLE_CALENDAR_EMBED_URL}
              className="h-[560px] w-full border-0"
              loading="lazy"
            />
          </div>
        </GlassCard>
      ) : loading ? (
        <LoadingCard />
      ) : events.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <p className="text-lg font-black text-slate-900">集団体操イベントがまだありません</p>
        </GlassCard>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {events.map((ev) => (
            <GlassCard key={ev.id} className="flex flex-col justify-between space-y-3">
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-950">
                    {formatDateTimeJst(ev.startAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => openEdit(ev)}
                    aria-label={`${ev.title} を編集`}
                    className="inline-flex min-h-10 items-center gap-1 rounded-xl border border-slate-300 bg-white px-3 text-xs font-extrabold text-slate-800 hover:bg-slate-50"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    編集
                  </button>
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
              <div className="space-y-2 pt-1">
                <Link to={`/t/events/${ev.id}`} className="block">
                  <Btn className="w-full">詳細・顧客登録・QR受付</Btn>
                </Link>
                <a
                  href={googleCalAddUrl(ev)}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white/85 px-3 py-2 text-xs font-extrabold text-slate-800 hover:bg-white"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Googleカレンダーに追加
                </a>
              </div>
            </GlassCard>
          ))}
        </div>
      )}

      <Modal open={modalOpen} title={editingId ? 'イベントを編集' : '新しい集団体操イベント'} onClose={() => setModalOpen(false)}>
        <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3 text-left">
          <div>
            <label htmlFor="ev-title" className="mb-1 block text-sm font-extrabold text-slate-800">
              イベント名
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
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            <div className="col-span-2 min-w-0 sm:col-span-1">
              <label htmlFor="ev-date" className="mb-1 block text-xs font-extrabold text-slate-800">
                開催日
              </label>
              <input
                id="ev-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="ev-start" className="mb-1 block text-xs font-extrabold text-slate-800">
                開始
              </label>
              <input
                id="ev-start"
                type="time"
                required
                value={startTime}
                onChange={(e) => setStartTime(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="ev-end" className="mb-1 block text-xs font-extrabold text-slate-800">
                終了
              </label>
              <input
                id="ev-end"
                type="time"
                required
                value={endTime}
                onChange={(e) => setEndTime(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-2.5 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>
          </div>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div className="min-w-0 sm:col-span-2">
              <label htmlFor="ev-venue" className="mb-1 block text-xs font-extrabold text-slate-800">
                会場
              </label>
              <input
                id="ev-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>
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
          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? '保存中…' : editingId ? '変更を保存' : 'イベントを作成'}
          </Btn>
        </form>
      </Modal>
    </div>
  );
}
