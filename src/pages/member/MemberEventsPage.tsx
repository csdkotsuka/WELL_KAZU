import { Calendar, CalendarDays, CheckCircle2, List, MapPin, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PARTICIPANT_STATUS_LABEL } from '../../../shared/constants';
import type { EventSummary } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

const GOOGLE_CALENDAR_EMBED_URL =
  'https://calendar.google.com/calendar/embed?src=c_98e7dfa2a2781397f4eca3de6e67f3566037a4ce0466ae362aef8c98cdaac9bc%40group.calendar.google.com&ctz=Asia%2FTokyo';

export function MemberEventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [tab, setTab] = useState<'list' | 'calendar'>('list');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setEvents(await api.get<EventSummary[]>('/events'));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function reserve(eventId: string) {
    setBusyId(eventId);
    setErr(null);
    try {
      await api.post(`/events/${eventId}/reserve`);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '予約に失敗しました');
    } finally {
      setBusyId(null);
    }
  }

  async function cancel(eventId: string) {
    setBusyId(eventId);
    setErr(null);
    try {
      await api.del(`/events/${eventId}/reserve`);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'キャンセルに失敗しました');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingCard />;

  const nowMs = Date.now();

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black text-slate-900">体操教室・イベント予約</h1>

      <div className="grid grid-cols-2 gap-2 rounded-3xl bg-white/80 p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl text-base font-black transition ${
            tab === 'list' ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm' : 'text-slate-800'
          }`}
        >
          <List className="h-5 w-5" />
          イベント一覧
        </button>
        <button
          type="button"
          onClick={() => setTab('calendar')}
          className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl text-base font-black transition ${
            tab === 'calendar' ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm' : 'text-slate-800'
          }`}
        >
          <CalendarDays className="h-5 w-5" />
          カレンダー
        </button>
      </div>

      <ErrorBanner message={err} />

      {tab === 'calendar' ? (
        <GlassCard className="space-y-3 p-3 sm:p-4">
          <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
            <iframe
              title="いきいき体操カレンダー"
              src={GOOGLE_CALENDAR_EMBED_URL}
              className="h-[520px] w-full border-0"
              loading="lazy"
            />
          </div>
          <p className="text-center text-sm font-bold text-slate-700">
            開催予定をカレンダーで確認できます。予約は「イベント一覧」から行えます。
          </p>
        </GlassCard>
      ) : (
        events.map((ev) => {
          const isReserved = ev.myStatus === 'reserved' || ev.myStatus === 'waitlisted';
          const isAttended = ev.myStatus === 'attended';
          const isPast = ev.status === 'completed' || new Date(ev.endAt).getTime() < nowMs;
          return (
            <GlassCard key={ev.id} className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1 text-sm font-extrabold text-sky-900">
                  <Calendar className="h-4 w-4" />
                  {formatDateTimeJst(ev.startAt)}
                </span>
                {ev.myStatus && ev.myStatus !== 'cancelled' && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-black text-emerald-950">
                    {PARTICIPANT_STATUS_LABEL[ev.myStatus]}
                  </span>
                )}
              </div>

              <h2 className="text-xl font-black text-slate-900">{ev.title}</h2>
              {ev.description && <p className="text-base font-bold text-slate-800">{ev.description}</p>}
              {ev.venue && (
                <p className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                  <MapPin className="h-4 w-4" />
                  {ev.venue}
                </p>
              )}
              <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
                <Users className="h-4 w-4" />
                現在の参加予定 {ev.reservedCount} / {ev.capacity} 名
              </p>

              {isAttended ? (
                <div className="flex items-center gap-2 rounded-2xl bg-emerald-100 px-4 py-3 text-base font-black text-emerald-950">
                  <CheckCircle2 className="h-5 w-5" />
                  出席済み
                </div>
              ) : isPast ? (
                <div className="rounded-2xl bg-slate-100 px-4 py-3 text-center text-base font-black text-slate-600">
                  このイベントは終了しました（予約できません）
                </div>
              ) : isReserved ? (
                <Btn variant="secondary" senior disabled={busyId === ev.id} onClick={() => void cancel(ev.id)} className="w-full">
                  予約を取り消す
                </Btn>
              ) : (
                <Btn senior disabled={busyId === ev.id} onClick={() => void reserve(ev.id)} className="w-full">
                  このイベントに予約する
                </Btn>
              )}
            </GlassCard>
          );
        })
      )}
    </div>
  );
}
