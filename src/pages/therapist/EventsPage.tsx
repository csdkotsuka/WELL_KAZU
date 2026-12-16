import { CalendarPlus, MapPin, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { EVENT_TYPE_LABEL } from '../../../shared/constants';
import type { EventSummary } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

export function EventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [filter, setFilter] = useState<'all' | 'group' | 'personal'>('all');
  const [showForm, setShowForm] = useState(false);

  const [type, setType] = useState<'group' | 'personal'>('group');
  const [title, setTitle] = useState('');
  const [venue, setVenue] = useState('松山市 みどり公民館 2F ホール');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [startTime, setStartTime] = useState('10:00');
  const [endTime, setEndTime] = useState('11:30');
  const [capacity, setCapacity] = useState(20);
  const [description, setDescription] = useState('');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const q = filter === 'all' ? '' : `?type=${filter}`;
      setEvents(await api.get<EventSummary[]>(`/events${q}`));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const startAt = new Date(`${date}T${startTime}:00+09:00`).toISOString();
      const endAt = new Date(`${date}T${endTime}:00+09:00`).toISOString();
      await api.post('/events', { type, title, venue, startAt, endAt, capacity, description });
      setShowForm(false);
      setTitle('');
      setDescription('');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '作成に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="イベント管理"
        subtitle="集団体操・パーソナルトレーニングの日程と定員"
        action={
          <Btn onClick={() => setShowForm((v) => !v)}>
            <CalendarPlus className="h-4 w-4" />
            {showForm ? '閉じる' : '新規イベント'}
          </Btn>
        }
      />

      <ErrorBanner message={err} />

      {showForm && (
        <GlassCard>
          <form onSubmit={(e) => void onCreate(e)} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="ev-type" className="mb-1 block text-sm font-extrabold text-slate-800">
                種別
              </label>
              <select
                id="ev-type"
                value={type}
                onChange={(e) => {
                  const v = e.target.value === 'personal' ? 'personal' : 'group';
                  setType(v);
                  setCapacity(v === 'personal' ? 1 : 20);
                }}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              >
                <option value="group">集団体操</option>
                <option value="personal">パーソナル</option>
              </select>
            </div>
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
            <div>
              <label htmlFor="ev-date" className="mb-1 block text-sm font-extrabold text-slate-800">
                開催日
              </label>
              <input
                id="ev-date"
                type="date"
                required
                value={date}
                onChange={(e) => setDate(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label htmlFor="ev-start" className="mb-1 block text-sm font-extrabold text-slate-800">
                  開始
                </label>
                <input
                  id="ev-start"
                  type="time"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3 text-base font-bold text-slate-900"
                />
              </div>
              <div>
                <label htmlFor="ev-end" className="mb-1 block text-sm font-extrabold text-slate-800">
                  終了
                </label>
                <input
                  id="ev-end"
                  type="time"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-3 text-base font-bold text-slate-900"
                />
              </div>
            </div>
            <div>
              <label htmlFor="ev-venue" className="mb-1 block text-sm font-extrabold text-slate-800">
                会場
              </label>
              <input
                id="ev-venue"
                value={venue}
                onChange={(e) => setVenue(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="ev-cap" className="mb-1 block text-sm font-extrabold text-slate-800">
                定員
              </label>
              <input
                id="ev-cap"
                type="number"
                min={1}
                max={200}
                value={capacity}
                onChange={(e) => setCapacity(Number(e.target.value))}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label htmlFor="ev-desc" className="mb-1 block text-sm font-extrabold text-slate-800">
                説明・内容
              </label>
              <input
                id="ev-desc"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="椅子を使った転倒予防体操"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div className="sm:col-span-2 flex justify-end">
              <Btn type="submit" disabled={busy}>
                {busy ? '保存中…' : 'イベントを作成'}
              </Btn>
            </div>
          </form>
        </GlassCard>
      )}

      <div className="flex gap-2">
        {(['all', 'group', 'personal'] as const).map((f) => (
          <button
            key={f}
            type="button"
            onClick={() => setFilter(f)}
            className={`min-h-11 rounded-2xl px-4 py-2 text-sm font-extrabold transition ${
              filter === f ? 'bg-slate-900 text-white' : 'bg-white/80 text-slate-800'
            }`}
          >
            {f === 'all' ? 'すべて' : EVENT_TYPE_LABEL[f]}
          </button>
        ))}
      </div>

      {loading ? (
        <LoadingCard />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {events.map((ev) => (
            <Link key={ev.id} to={`/t/events/${ev.id}`} className="block">
              <GlassCard className="h-full space-y-2 transition hover:border-slate-900">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-sky-100 px-3 py-1 text-xs font-extrabold text-sky-950">
                    {EVENT_TYPE_LABEL[ev.type]}
                  </span>
                  <span className="text-xs font-extrabold text-slate-700">{formatDateTimeJst(ev.startAt)}</span>
                </div>
                <h2 className="text-xl font-black text-slate-900">{ev.title}</h2>
                {ev.venue && (
                  <p className="flex items-center gap-1.5 text-sm font-bold text-slate-700">
                    <MapPin className="h-4 w-4" />
                    {ev.venue}
                  </p>
                )}
                <p className="flex items-center gap-1.5 text-sm font-extrabold text-slate-900">
                  <Users className="h-4 w-4" />
                  出席 {ev.attendedCount} 名 / 予約 {ev.reservedCount} 名（定員 {ev.capacity}）
                </p>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
