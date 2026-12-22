import { Calendar, CalendarDays, CheckCircle2, Eye, List, MapPin, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { PARTICIPANT_STATUS_LABEL } from '../../../shared/constants';
import type { EventSummary } from '../../../shared/types';
import { EventCalendarView } from '../../components/EventCalendarView';
import { EventStatusBadge, FlyerModal } from '../../components/EventFormFields';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst, formatTimeJst } from '../../lib/format';

export function MemberEventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [tab, setTab] = useState<'list' | 'calendar'>('list');
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [flyerModal, setFlyerModal] = useState<{ title: string; url: string } | null>(null);
  const [detailEvent, setDetailEvent] = useState<EventSummary | null>(null);
  const [confirmEvent, setConfirmEvent] = useState<EventSummary | null>(null);
  const [cancelConfirmEvent, setCancelConfirmEvent] = useState<EventSummary | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.get<EventSummary[]>('/events');
      setEvents(list);
      setDetailEvent((prev) => (prev ? list.find((e) => e.id === prev.id) ?? null : null));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  const syncWithGoogle = useCallback(async () => {
    try {
      const res = await api.post<{ pulled: number; pushed: number; configured: boolean }>('/events/sync-calendar');
      if (res.configured && res.pulled > 0) {
        await load();
      }
    } catch {
      // 同期エラー時は既存表示を維持
    }
  }, [load]);

  useEffect(() => {
    void load().then(() => syncWithGoogle());
  }, [load, syncWithGoogle]);

  async function reserve(eventId: string) {
    setBusyId(eventId);
    setErr(null);
    setDoneMsg(null);
    try {
      await api.post(`/events/${eventId}/reserve`);
      setConfirmEvent(null);
      setDetailEvent(null);
      setDoneMsg('予約が確定しました！当日のご参加をお待ちしています。');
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
    setDoneMsg(null);
    try {
      await api.del(`/events/${eventId}/reserve`);
      setCancelConfirmEvent(null);
      setDetailEvent(null);
      setDoneMsg('予約を取り消しました。');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'キャンセルに失敗しました');
    } finally {
      setBusyId(null);
    }
  }

  if (loading) return <LoadingCard />;

  const nowMs = Date.now();

  function getEventState(ev: EventSummary) {
    const isReserved = ev.myStatus === 'reserved' || ev.myStatus === 'waitlisted';
    const isAttended = ev.myStatus === 'attended';
    const isPast = ev.status === 'completed' || new Date(ev.endAt).getTime() < nowMs;
    return { isReserved, isAttended, isPast };
  }

  function renderCardAction(ev: EventSummary) {
    const { isAttended } = getEventState(ev);
    return (
      <div className="space-y-2">
        {isAttended && (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-100 px-4 py-2.5 text-base font-black text-emerald-950">
            <CheckCircle2 className="h-5 w-5" />
            出席済み
          </div>
        )}
        <Btn variant="secondary" senior onClick={() => setDetailEvent(ev)} className="w-full">
          <Eye className="h-5 w-5" />
          詳細を見る
        </Btn>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-black text-slate-900">体操教室・イベント予約</h1>

      <div className="grid grid-cols-2 gap-2 rounded-3xl bg-white/80 p-1.5 shadow-xs">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl text-base font-black transition ${
            tab === 'list' ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm' : 'text-slate-800'
          }`}
        >
          <List className="h-5 w-5" />
          イベント一覧
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('calendar');
            void syncWithGoogle();
          }}
          className={`flex min-h-12 items-center justify-center gap-2 rounded-2xl text-base font-black transition ${
            tab === 'calendar' ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm' : 'text-slate-800'
          }`}
        >
          <CalendarDays className="h-5 w-5" />
          カレンダー
        </button>
      </div>

      <ErrorBanner message={err} />

      {doneMsg && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-2xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-base font-black text-emerald-950"
        >
          <CheckCircle2 className="h-5 w-5 shrink-0" />
          <span>{doneMsg}</span>
        </div>
      )}

      {tab === 'calendar' ? (
        <EventCalendarView events={events} renderAction={renderCardAction} />
      ) : (
        events.map((ev) => (
          <GlassCard key={ev.id} className="space-y-3">
            {ev.hasFlyer && (
              <button
                type="button"
                onClick={() => setFlyerModal({ title: ev.title, url: `/api/events/${ev.id}/flyer` })}
                className="block w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
              >
                <img
                  src={`/api/events/${ev.id}/flyer`}
                  alt={`${ev.title} フライヤー`}
                  className="max-h-60 w-full object-contain"
                />
              </button>
            )}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1 text-sm font-extrabold text-sky-900">
                <Calendar className="h-4 w-4" />
                {formatDateTimeJst(ev.startAt)}
              </span>
              <div className="flex items-center gap-1.5">
                <EventStatusBadge status={ev.status} />
                {ev.myStatus && ev.myStatus !== 'cancelled' && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-sm font-black text-emerald-950">
                    {PARTICIPANT_STATUS_LABEL[ev.myStatus]}
                  </span>
                )}
              </div>
            </div>

            <h2 className="text-xl font-black text-slate-900">{ev.title}</h2>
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

            {renderCardAction(ev)}
          </GlassCard>
        ))
      )}

      {/* イベント詳細モーダル */}
      <Modal open={Boolean(detailEvent)} title={detailEvent?.title ?? ''} onClose={() => setDetailEvent(null)}>
        {detailEvent && (() => {
          const { isReserved, isAttended, isPast } = getEventState(detailEvent);
          return (
            <div className="mt-4 space-y-4 text-left">
              {detailEvent.hasFlyer && (
                <button
                  type="button"
                  onClick={() => setFlyerModal({ title: detailEvent.title, url: `/api/events/${detailEvent.id}/flyer` })}
                  className="block w-full overflow-hidden rounded-2xl border border-slate-200 bg-slate-50"
                >
                  <img
                    src={`/api/events/${detailEvent.id}/flyer`}
                    alt={`${detailEvent.title} フライヤー`}
                    className="max-h-64 w-full object-contain"
                  />
                </button>
              )}

              <div className="space-y-2 rounded-2xl bg-slate-50 p-4">
                <div className="flex flex-wrap items-center gap-2">
                  <EventStatusBadge status={detailEvent.status} />
                  {detailEvent.myStatus && detailEvent.myStatus !== 'cancelled' && (
                    <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-sm font-black text-emerald-950">
                      {PARTICIPANT_STATUS_LABEL[detailEvent.myStatus]}
                    </span>
                  )}
                </div>
                <p className="flex items-center gap-2 text-base font-black text-slate-900">
                  <Calendar className="h-5 w-5 shrink-0 text-sky-700" />
                  <span>
                    {formatDateTimeJst(detailEvent.startAt)} 〜 {formatTimeJst(detailEvent.endAt)}
                  </span>
                </p>
                {detailEvent.venue && (
                  <p className="flex items-center gap-2 text-base font-bold text-slate-800">
                    <MapPin className="h-5 w-5 shrink-0 text-slate-600" />
                    <span>{detailEvent.venue}</span>
                  </p>
                )}
                <p className="flex items-center gap-2 text-base font-bold text-slate-800">
                  <Users className="h-5 w-5 shrink-0 text-slate-600" />
                  <span>
                    参加予定 {detailEvent.reservedCount} / {detailEvent.capacity} 名
                  </span>
                </p>
              </div>

              {detailEvent.description && (
                <p className="whitespace-pre-wrap text-base leading-relaxed font-bold text-slate-800">
                  {detailEvent.description}
                </p>
              )}

              {isAttended ? (
                <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-100 px-4 py-3 text-base font-black text-emerald-950">
                  <CheckCircle2 className="h-5 w-5" />
                  出席済みです
                </div>
              ) : isPast ? (
                <div className="rounded-2xl bg-slate-100 px-4 py-3 text-center text-base font-black text-slate-600">
                  このイベントは終了しました
                </div>
              ) : isReserved ? (
                <Btn
                  variant="secondary"
                  senior
                  disabled={busyId === detailEvent.id}
                  onClick={() => setCancelConfirmEvent(detailEvent)}
                  className="w-full"
                >
                  予約を取り消す
                </Btn>
              ) : (
                <Btn
                  senior
                  disabled={busyId === detailEvent.id}
                  onClick={() => setConfirmEvent(detailEvent)}
                  className="w-full"
                >
                  予約へ進む
                </Btn>
              )}
            </div>
          );
        })()}
      </Modal>

      {/* 予約確認モーダル（ワンクッション） */}
      <Modal open={Boolean(confirmEvent)} title="予約内容のご確認" onClose={() => setConfirmEvent(null)}>
        {confirmEvent && (
          <div className="mt-4 space-y-4 text-left">
            <p className="text-base font-bold text-slate-800">以下の内容で予約を確定してよろしいですか？</p>
            <div className="space-y-1.5 rounded-2xl border border-sky-200 bg-sky-50/70 p-4">
              <p className="text-lg font-black text-slate-900">{confirmEvent.title}</p>
              <p className="text-base font-bold text-slate-800">
                日時：{formatDateTimeJst(confirmEvent.startAt)} 〜 {formatTimeJst(confirmEvent.endAt)}
              </p>
              {confirmEvent.venue && <p className="text-base font-bold text-slate-800">会場：{confirmEvent.venue}</p>}
            </div>
            <p className="text-sm font-bold text-slate-600">
              ※ 今後、ご予約内容のメール／LINE 通知にも対応予定です。マイページでメールアドレスをご登録いただけます。
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Btn variant="secondary" senior onClick={() => setConfirmEvent(null)}>
                戻る
              </Btn>
              <Btn senior disabled={busyId === confirmEvent.id} onClick={() => void reserve(confirmEvent.id)}>
                {busyId === confirmEvent.id ? '予約中…' : '予約を確定する'}
              </Btn>
            </div>
          </div>
        )}
      </Modal>

      {/* キャンセル確認モーダル */}
      <Modal
        open={Boolean(cancelConfirmEvent)}
        title="予約取り消しのご確認"
        onClose={() => setCancelConfirmEvent(null)}
      >
        {cancelConfirmEvent && (
          <div className="mt-4 space-y-4 text-left">
            <p className="text-base font-bold text-slate-800">
              「{cancelConfirmEvent.title}」の予約を取り消してよろしいですか？
            </p>
            <div className="grid grid-cols-2 gap-2">
              <Btn variant="secondary" senior onClick={() => setCancelConfirmEvent(null)}>
                戻る
              </Btn>
              <Btn
                variant="danger"
                senior
                disabled={busyId === cancelConfirmEvent.id}
                onClick={() => void cancel(cancelConfirmEvent.id)}
              >
                {busyId === cancelConfirmEvent.id ? '処理中…' : '取り消す'}
              </Btn>
            </div>
          </div>
        )}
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
