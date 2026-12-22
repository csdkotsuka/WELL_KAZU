import {
  Calendar,
  CalendarDays,
  CheckCircle2,
  Download,
  Eye,
  EyeOff,
  List,
  Lock,
  MapPin,
  Navigation,
  Receipt,
  Users,
} from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { formatYen, PARTICIPANT_STATUS_LABEL } from '../../../shared/constants';
import type { EventSummary, ReceiptData } from '../../../shared/types';
import { EventCalendarView } from '../../components/EventCalendarView';
import { EventStatusBadge, FlyerModal } from '../../components/EventFormFields';
import { Btn, ErrorBanner, GlassCard, LoadingCard, Modal } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst, formatTimeJst } from '../../lib/format';
import { downloadReceiptPdf } from '../../lib/receiptPdf';

function googleMapsDirUrl(venue: string | null, venueAddress: string | null): string | null {
  const dest = venueAddress?.trim() || venue?.trim() || '';
  if (!dest) return null;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(dest)}`;
}

export function MemberEventsPage() {
  const [events, setEvents] = useState<EventSummary[]>([]);
  const [receiptMap, setReceiptMap] = useState<Map<string, ReceiptData>>(new Map());
  const [tab, setTab] = useState<'list' | 'calendar'>('list');
  const [hidePast, setHidePast] = useState(true);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [flyerModal, setFlyerModal] = useState<{ title: string; url: string } | null>(null);
  const [detailEvent, setDetailEvent] = useState<EventSummary | null>(null);
  const [confirmEvent, setConfirmEvent] = useState<EventSummary | null>(null);
  const [cancelConfirmEvent, setCancelConfirmEvent] = useState<EventSummary | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [list, receipts] = await Promise.all([
        api.get<EventSummary[]>('/events'),
        api.get<ReceiptData[]>('/receipts').catch(() => [] as ReceiptData[]),
      ]);
      setEvents(list);
      setReceiptMap(new Map(receipts.map((r) => [r.eventId, r])));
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

  async function onDownloadReceipt(eventId: string) {
    setPdfBusyId(eventId);
    setErr(null);
    try {
      const issued = await api.get<ReceiptData>(`/receipts/${encodeURIComponent(eventId)}`);
      await downloadReceiptPdf(issued);
      setDoneMsg('領収書（A4縦PDF）をダウンロードしました。');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '領収書PDFのダウンロードに失敗しました');
    } finally {
      setPdfBusyId(null);
    }
  }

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
    const receipt = receiptMap.get(ev.id) ?? null;
    const canDownloadReceipt = Boolean(receipt?.canDownload);
    return { isReserved, isAttended, isPast, receipt, canDownloadReceipt };
  }

  const pastCount = events.filter((ev) => getEventState(ev).isPast).length;
  const visibleListEvents = hidePast ? events.filter((ev) => !getEventState(ev).isPast) : events;

  function renderCardAction(ev: EventSummary) {
    const { isAttended, canDownloadReceipt } = getEventState(ev);
    const mapUrl = googleMapsDirUrl(ev.venue, ev.venueAddress);
    return (
      <div className="space-y-2">
        {isAttended && (
          <div className="flex items-center gap-2 rounded-2xl bg-emerald-100 px-4 py-2.5 text-base font-black text-emerald-950">
            <CheckCircle2 className="h-5 w-5" />
            出席済み
          </div>
        )}
        {canDownloadReceipt && (
          <div className="flex flex-wrap gap-2">
            <Btn
              senior
              disabled={pdfBusyId === ev.id}
              onClick={() => void onDownloadReceipt(ev.id)}
              className="flex-1"
            >
              <Download className="h-5 w-5" />
              {pdfBusyId === ev.id ? '作成中…' : '領収書PDFをダウンロード'}
            </Btn>
            <Link
              to={`/print/receipts/${ev.id}`}
              className="inline-flex min-h-14 items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 text-base font-extrabold text-slate-900 hover:bg-slate-50"
            >
              <Receipt className="h-5 w-5 text-orange-700" />
              見る
            </Link>
          </div>
        )}
        <div className="flex flex-wrap gap-2">
          <Btn variant="secondary" senior onClick={() => setDetailEvent(ev)} className="flex-1">
            <Eye className="h-5 w-5" />
            詳細を見る
          </Btn>
          {mapUrl && (
            <a
              href={mapUrl}
              target="_blank"
              rel="noreferrer"
              className="inline-flex min-h-14 items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 text-sm font-extrabold text-slate-900 hover:bg-slate-50"
            >
              <Navigation className="h-4 w-4 text-orange-700" />
              ルート案内
            </a>
          )}
        </div>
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
        <div className="space-y-4">
          {pastCount > 0 && (
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setHidePast((v) => !v)}
                className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl border border-slate-300 bg-white/90 px-4 py-2 text-sm font-extrabold text-slate-800 hover:bg-white"
              >
                {hidePast ? <Eye className="h-4 w-4" /> : <EyeOff className="h-4 w-4" />}
                {hidePast ? `過去のイベントも表示（${pastCount}件）` : '過去のイベントを非表示にする'}
              </button>
            </div>
          )}

          {visibleListEvents.length === 0 ? (
            <GlassCard className="p-8 text-center">
              <p className="text-lg font-black text-slate-900">現在予定されているイベントはありません</p>
              {pastCount > 0 && hidePast && (
                <button
                  type="button"
                  onClick={() => setHidePast(false)}
                  className="mt-3 text-sm font-extrabold text-orange-800 underline"
                >
                  過去のイベントを表示する
                </button>
              )}
            </GlassCard>
          ) : (
            visibleListEvents.map((ev) => {
              const isPersonal = ev.type === 'personal';
              return (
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
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isPersonal && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-3 py-1 text-sm font-black text-violet-950">
                          <Lock className="h-3.5 w-3.5" />
                          パーソナル（ご本人専用）
                        </span>
                      )}
                      <span className="inline-flex items-center gap-1 text-sm font-extrabold text-sky-900">
                        <Calendar className="h-4 w-4" />
                        {formatDateTimeJst(ev.startAt)}
                      </span>
                    </div>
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

                  <div className="flex flex-wrap items-center gap-2">
                    <span className="rounded-full bg-amber-100 px-3.5 py-1 text-base font-black text-amber-950">
                      {isPersonal ? '料金' : '参加費'}：{ev.fee > 0 ? formatYen(ev.fee) : '無料'}
                    </span>
                  </div>

                  {(ev.venue || ev.venueAddress) && (
                    <div className="space-y-0.5">
                      {ev.venue && (
                        <p className="flex items-center gap-1.5 text-base font-bold text-slate-700">
                          <MapPin className="h-4 w-4 shrink-0" />
                          {ev.venue}
                        </p>
                      )}
                      {ev.venueAddress && (
                        <p className="pl-5.5 text-sm font-bold text-slate-600">{ev.venueAddress}</p>
                      )}
                    </div>
                  )}
                  {!isPersonal && (
                    <p className="flex items-center gap-1.5 text-base font-extrabold text-slate-800">
                      <Users className="h-4 w-4" />
                      現在の参加予定 {ev.reservedCount} / {ev.capacity} 名
                    </p>
                  )}

                  {renderCardAction(ev)}
                </GlassCard>
              );
            })
          )}
        </div>
      )}

      {/* イベント詳細モーダル */}
      <Modal open={Boolean(detailEvent)} title={detailEvent?.title ?? ''} onClose={() => setDetailEvent(null)}>
        {detailEvent && (() => {
          const { isReserved, isAttended, isPast, canDownloadReceipt } = getEventState(detailEvent);
          const isPersonal = detailEvent.type === 'personal';
          const mapUrl = googleMapsDirUrl(detailEvent.venue, detailEvent.venueAddress);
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
                  {isPersonal && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-3 py-0.5 text-sm font-black text-violet-950">
                      <Lock className="h-3.5 w-3.5" />
                      パーソナル（ご本人専用）
                    </span>
                  )}
                  <EventStatusBadge status={detailEvent.status} />
                  {detailEvent.myStatus && detailEvent.myStatus !== 'cancelled' && (
                    <span className="rounded-full bg-emerald-100 px-3 py-0.5 text-sm font-black text-emerald-950">
                      {PARTICIPANT_STATUS_LABEL[detailEvent.myStatus]}
                    </span>
                  )}
                </div>
                <p className="flex items-center gap-2 text-base font-black text-slate-900">
                  <Calendar className="h-5 w-5 shrink-0 text-orange-700" />
                  <span>
                    {formatDateTimeJst(detailEvent.startAt)} 〜 {formatTimeJst(detailEvent.endAt)}
                  </span>
                </p>
                <p className="inline-block rounded-xl bg-amber-100 px-3 py-1 text-base font-black text-amber-950">
                  {isPersonal ? '料金' : '参加費'}：{detailEvent.fee > 0 ? formatYen(detailEvent.fee) : '無料'}
                </p>
                {(detailEvent.venue || detailEvent.venueAddress) && (
                  <div className="space-y-1">
                    {detailEvent.venue && (
                      <p className="flex items-center gap-2 text-base font-bold text-slate-800">
                        <MapPin className="h-5 w-5 shrink-0 text-slate-600" />
                        <span>{detailEvent.venue}</span>
                      </p>
                    )}
                    {detailEvent.venueAddress && (
                      <p className="pl-7 text-sm font-bold text-slate-600">{detailEvent.venueAddress}</p>
                    )}
                    {mapUrl && (
                      <div className="pl-7 pt-1">
                        <a
                          href={mapUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-orange-300 bg-orange-50 px-3.5 py-2 text-sm font-extrabold text-orange-950 hover:bg-orange-100"
                        >
                          <Navigation className="h-4 w-4" />
                          Google マップでルート案内
                        </a>
                      </div>
                    )}
                  </div>
                )}
                {!isPersonal && (
                  <p className="flex items-center gap-2 text-base font-bold text-slate-800">
                    <Users className="h-5 w-5 shrink-0 text-slate-600" />
                    <span>
                      参加予定 {detailEvent.reservedCount} / {detailEvent.capacity} 名
                    </span>
                  </p>
                )}
              </div>

              {detailEvent.description && (
                <p className="whitespace-pre-wrap text-base leading-relaxed font-bold text-slate-800">
                  {detailEvent.description}
                </p>
              )}

              {canDownloadReceipt && (
                <div className="space-y-2 rounded-2xl border border-amber-300 bg-amber-50/70 p-3">
                  <Btn
                    senior
                    disabled={pdfBusyId === detailEvent.id}
                    onClick={() => void onDownloadReceipt(detailEvent.id)}
                    className="w-full"
                  >
                    <Download className="h-5 w-5" />
                    {pdfBusyId === detailEvent.id ? 'PDFを作成中…' : '領収書PDFをダウンロード'}
                  </Btn>
                  <Link to={`/print/receipts/${detailEvent.id}`} className="block">
                    <Btn variant="secondary" senior className="w-full">
                      <Receipt className="h-5 w-5" />
                      領収書プレビュー・印刷画面へ
                    </Btn>
                  </Link>
                </div>
              )}

              {isPersonal ? (
                <p className="rounded-2xl bg-violet-50 px-4 py-3 text-center text-sm font-bold text-violet-950">
                  パーソナルトレーニングの日時変更は先生へご連絡ください。
                </p>
              ) : isAttended ? (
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
            <div className="space-y-1.5 rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
              <p className="text-lg font-black text-slate-900">{confirmEvent.title}</p>
              <p className="text-base font-bold text-slate-800">
                日時：{formatDateTimeJst(confirmEvent.startAt)} 〜 {formatTimeJst(confirmEvent.endAt)}
              </p>
              <p className="text-base font-black text-amber-950">
                参加費：{confirmEvent.fee > 0 ? formatYen(confirmEvent.fee) : '無料'}
              </p>
              {confirmEvent.venue && <p className="text-base font-bold text-slate-800">会場：{confirmEvent.venue}</p>}
            </div>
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
