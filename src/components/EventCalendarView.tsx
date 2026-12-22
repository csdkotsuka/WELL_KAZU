import { ChevronLeft, ChevronRight, MapPin, Users } from 'lucide-react';
import { useMemo, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import type { EventSummary } from '../../shared/types';
import { formatTimeJst } from '../lib/format';
import { GlassCard } from './ui';

function toJstYmd(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate;
  if (Number.isNaN(d.getTime())) return '';
  return new Date(d.getTime() + 9 * 3600_000).toISOString().slice(0, 10);
}

function toJstHourMinute(iso: string): { hour: number; minute: number } {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return { hour: 9, minute: 0 };
  const jst = new Date(d.getTime() + 9 * 3600_000);
  return { hour: jst.getUTCHours(), minute: jst.getUTCMinutes() };
}

function addDaysYmd(ymd: string, diff: number): string {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + diff);
  return d.toISOString().slice(0, 10);
}

const WEEKDAYS = ['日', '月', '火', '水', '木', '金', '土'] as const;
// 週間表示の日中時間帯（8時〜19時）
const DAY_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19] as const;

export function EventCalendarView({
  events,
  renderAction,
  onSelectEvent,
}: {
  events: EventSummary[];
  renderAction?: (ev: EventSummary) => ReactNode;
  onSelectEvent?: (ev: EventSummary) => void;
}) {
  const todayYmd = useMemo(() => toJstYmd(new Date()), []);
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [cursorYmd, setCursorYmd] = useState<string>(() => todayYmd);
  const [selectedYmd, setSelectedYmd] = useState<string>(() => todayYmd);
  const [dragOffsetX, setDragOffsetX] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const selectedCardRef = useRef<HTMLDivElement | null>(null);
  const touchStartRef = useRef<{ x: number; y: number } | null>(null);
  const touchDeltaXRef = useRef(0);
  const isSwipingRef = useRef(false);
  const suppressClickUntilRef = useRef(0);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventSummary[]>();
    for (const ev of events) {
      if (ev.status === 'cancelled') continue;
      const ymd = toJstYmd(ev.startAt);
      if (!ymd) continue;
      const list = map.get(ymd) ?? [];
      list.push(ev);
      map.set(ymd, list);
    }
    for (const list of map.values()) {
      list.sort((a, b) => a.startAt.localeCompare(b.startAt));
    }
    return map;
  }, [events]);

  const year = Number(cursorYmd.slice(0, 4));
  const month = Number(cursorYmd.slice(5, 7));

  const cells = useMemo(() => {
    if (viewMode === 'week') {
      const base = new Date(`${cursorYmd}T00:00:00Z`);
      const dow = base.getUTCDay();
      const sunday = addDaysYmd(cursorYmd, -dow);
      return Array.from({ length: 7 }, (_, i) => {
        const ymd = addDaysYmd(sunday, i);
        return { ymd, inMonth: Number(ymd.slice(5, 7)) === month };
      });
    }

    const firstYmd = `${year}-${String(month).padStart(2, '0')}-01`;
    const firstDate = new Date(`${firstYmd}T00:00:00Z`);
    const startDow = firstDate.getUTCDay();
    const daysInMonth = new Date(Date.UTC(year, month, 0)).getUTCDate();
    const totalCells = Math.ceil((startDow + daysInMonth) / 7) * 7;

    return Array.from({ length: totalCells }, (_, i) => {
      const dayOffset = i - startDow;
      const ymd = addDaysYmd(firstYmd, dayOffset);
      return { ymd, inMonth: dayOffset >= 0 && dayOffset < daysInMonth };
    });
  }, [viewMode, cursorYmd, year, month]);

  function movePeriod(dir: -1 | 1) {
    if (viewMode === 'week') {
      setCursorYmd((prev) => addDaysYmd(prev, dir * 7));
      return;
    }
    setCursorYmd((prev) => {
      const y = Number(prev.slice(0, 4));
      const m = Number(prev.slice(5, 7));
      return new Date(Date.UTC(y, m - 1 + dir, 1)).toISOString().slice(0, 10);
    });
  }

  function handleSelectDay(ymd: string, scrollToCard = false) {
    if (Date.now() < suppressClickUntilRef.current) return;
    setSelectedYmd(ymd);
    if (scrollToCard) {
      window.setTimeout(() => {
        selectedCardRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 40);
    }
  }

  function onTouchStart(e: TouchEvent<HTMLDivElement>) {
    const touch = e.touches[0];
    if (!touch) return;
    touchStartRef.current = { x: touch.clientX, y: touch.clientY };
    touchDeltaXRef.current = 0;
    isSwipingRef.current = false;
    setIsDragging(false);
  }

  function onTouchMove(e: TouchEvent<HTMLDivElement>) {
    const start = touchStartRef.current;
    const touch = e.touches[0];
    if (!start || !touch) return;
    const dx = touch.clientX - start.x;
    const dy = touch.clientY - start.y;

    if (!isSwipingRef.current) {
      if (Math.abs(dy) > Math.abs(dx) && Math.abs(dy) > 8) {
        touchStartRef.current = null;
        return;
      }
      if (Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy)) {
        isSwipingRef.current = true;
        setIsDragging(true);
      } else {
        return;
      }
    }

    touchDeltaXRef.current = dx;
    const clamped = Math.max(-96, Math.min(96, dx * 0.45));
    setDragOffsetX(clamped);
  }

  function onTouchEnd() {
    const dx = touchDeltaXRef.current;
    const wasSwiping = isSwipingRef.current;
    touchStartRef.current = null;
    touchDeltaXRef.current = 0;
    isSwipingRef.current = false;
    setIsDragging(false);
    setDragOffsetX(0);

    if (wasSwiping) {
      suppressClickUntilRef.current = Date.now() + 250;
      if (dx <= -45) {
        movePeriod(1);
      } else if (dx >= 45) {
        movePeriod(-1);
      }
    }
  }

  const selectedEvents = eventsByDay.get(selectedYmd) ?? [];

  return (
    <div className="space-y-4">
      <GlassCard className="space-y-4 overflow-hidden p-3 sm:p-5">
        {/* カレンダーヘッダー */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-black text-slate-900 sm:text-2xl">
              {year}年{month}月
            </h2>
            <div className="flex items-center gap-1">
              <button
                type="button"
                aria-label="前の期間"
                onClick={() => movePeriod(-1)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => {
                  setCursorYmd(todayYmd);
                  setSelectedYmd(todayYmd);
                }}
                className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm font-extrabold text-slate-800 hover:bg-slate-50"
              >
                今月
              </button>
              <button
                type="button"
                aria-label="次の期間"
                onClick={() => movePeriod(1)}
                className="flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-800 hover:bg-slate-50"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </div>
          </div>

          <div className="inline-flex rounded-full border border-slate-200 bg-slate-100/90 p-1">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`min-h-11 rounded-full px-4 py-2 text-sm font-extrabold transition ${
                viewMode === 'month'
                  ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                  : 'text-slate-700'
              }`}
            >
              月間
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`min-h-11 rounded-full px-4 py-2 text-sm font-extrabold transition ${
                viewMode === 'week'
                  ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                  : 'text-slate-700'
              }`}
            >
              週間
            </button>
          </div>
        </div>

        {/* スワイプ領域（曜日ヘッダー＋日付グリッド／週間タイムグリッド） */}
        <div
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
          style={{
            transform: dragOffsetX !== 0 ? `translate3d(${dragOffsetX}px, 0, 0)` : undefined,
          }}
          className={`touch-pan-y select-none space-y-1 motion-reduce:transform-none ${
            isDragging ? '' : 'transition-transform duration-200 ease-out motion-reduce:transition-none'
          }`}
        >
          {viewMode === 'month' ? (
            <>
              {/* 曜日ヘッダー */}
              <div className="grid grid-cols-7 gap-1 text-center text-xs font-black">
                {WEEKDAYS.map((w, idx) => (
                  <div
                    key={w}
                    className={`py-1 ${idx === 0 ? 'text-rose-600' : idx === 6 ? 'text-sky-600' : 'text-slate-600'}`}
                  >
                    {w}
                  </div>
                ))}
              </div>

              {/* 月間日付グリッド */}
              <div className="grid grid-cols-7 gap-1">
                {cells.map(({ ymd, inMonth }) => {
                  const dayEvents = eventsByDay.get(ymd) ?? [];
                  const dayNum = Number(ymd.slice(8, 10));
                  const isSelected = ymd === selectedYmd;
                  const isToday = ymd === todayYmd;
                  const dow = new Date(`${ymd}T00:00:00Z`).getUTCDay();

                  return (
                    <button
                      key={ymd}
                      type="button"
                      onClick={() => handleSelectDay(ymd, dayEvents.length > 0)}
                      className={`flex min-h-20 flex-col items-stretch rounded-2xl border p-1 text-left transition sm:min-h-24 sm:p-1.5 ${
                        isSelected
                          ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-md'
                          : isToday
                            ? 'border-sky-400 bg-sky-50/70 text-slate-900'
                            : inMonth
                              ? 'border-slate-100 bg-white/85 text-slate-900 hover:border-slate-300'
                              : 'border-transparent bg-white/30 text-slate-400'
                      }`}
                    >
                      <span
                        className={`mb-1 text-center text-xs font-black sm:text-sm ${
                          isSelected
                            ? 'text-white'
                            : !inMonth
                              ? 'text-slate-400'
                              : dow === 0
                                ? 'text-rose-600'
                                : dow === 6
                                  ? 'text-sky-600'
                                  : 'text-slate-900'
                        }`}
                      >
                        {dayNum}
                      </span>

                      <div className="flex flex-col gap-0.5 overflow-hidden">
                        {dayEvents.slice(0, 3).map((ev) => {
                          const isMine = ev.myStatus === 'reserved' || ev.myStatus === 'attended';
                          const isPersonal = ev.type === 'personal';
                          return (
                            <span
                              key={ev.id}
                              className={`block truncate rounded-md px-1 py-0.5 text-[10px] font-extrabold leading-tight sm:text-[11px] ${
                                isSelected
                                  ? 'bg-white/25 text-white'
                                  : isPersonal
                                    ? 'bg-violet-100 text-violet-950'
                                    : isMine
                                      ? 'bg-emerald-100 text-emerald-950'
                                      : ev.status === 'completed'
                                        ? 'bg-slate-100 text-slate-700'
                                        : 'bg-sky-100 text-sky-950'
                              }`}
                            >
                              {isPersonal ? `個別 ${ev.title}` : ev.title}
                            </span>
                          );
                        })}
                        {dayEvents.length > 3 && (
                          <span
                            className={`text-center text-[10px] font-extrabold ${
                              isSelected ? 'text-white/90' : 'text-slate-500'
                            }`}
                          >
                            +{dayEvents.length - 3}件
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            /* 週間表示：左側に日中時間帯（8時〜19時）を表示 */
            <div className="overflow-x-auto">
              <div className="min-w-[540px]">
                {/* 曜日ヘッダー */}
                <div className="grid grid-cols-[44px_repeat(7,1fr)] gap-1 pb-1">
                  <div />
                  {cells.map(({ ymd }) => {
                    const dayNum = Number(ymd.slice(8, 10));
                    const dow = new Date(`${ymd}T00:00:00Z`).getUTCDay();
                    const isSelected = ymd === selectedYmd;
                    const isToday = ymd === todayYmd;
                    return (
                      <button
                        key={ymd}
                        type="button"
                        onClick={() => handleSelectDay(ymd, (eventsByDay.get(ymd) ?? []).length > 0)}
                        className={`flex flex-col items-center rounded-xl py-1.5 text-xs font-black transition ${
                          isSelected
                            ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white'
                            : isToday
                              ? 'bg-sky-100 text-sky-950'
                              : 'text-slate-800 hover:bg-slate-100'
                        }`}
                      >
                        <span
                          className={
                            isSelected ? 'text-white/90' : dow === 0 ? 'text-rose-600' : dow === 6 ? 'text-sky-600' : 'text-slate-600'
                          }
                        >
                          {WEEKDAYS[dow]}
                        </span>
                        <span className="text-sm">{dayNum}</span>
                      </button>
                    );
                  })}
                </div>

                {/* 時間帯ごとの行 */}
                <div className="divide-y divide-slate-100 rounded-2xl border border-slate-200/80 bg-white/80">
                  {DAY_HOURS.map((hour) => (
                    <div key={hour} className="grid min-h-10 grid-cols-[44px_repeat(7,1fr)] gap-1 px-1 py-0.5">
                      <div className="flex items-start justify-end pr-1.5 pt-0.5 text-[11px] font-extrabold text-slate-600">
                        {hour}:00
                      </div>
                      {cells.map(({ ymd }) => {
                        const slotEvents = (eventsByDay.get(ymd) ?? []).filter((ev) => {
                          const { hour: h } = toJstHourMinute(ev.startAt);
                          if (hour === 8) return h <= 8;
                          if (hour === 19) return h >= 19;
                          return h === hour;
                        });
                        return (
                          <div key={`${ymd}-${hour}`} className="flex flex-col gap-0.5">
                            {slotEvents.map((ev) => {
                              const isMine = ev.myStatus === 'reserved' || ev.myStatus === 'attended';
                              const isPersonal = ev.type === 'personal';
                              return (
                                <button
                                  key={ev.id}
                                  type="button"
                                  onClick={() => handleSelectDay(ymd, true)}
                                  className={`w-full truncate rounded-lg px-1.5 py-1 text-left text-[11px] font-extrabold leading-tight shadow-2xs ${
                                    isPersonal
                                      ? 'bg-violet-100 text-violet-950'
                                      : isMine
                                        ? 'bg-emerald-100 text-emerald-950'
                                        : ev.status === 'completed'
                                          ? 'bg-slate-200 text-slate-700'
                                          : 'bg-sky-100 text-sky-950'
                                  }`}
                                >
                                  {formatTimeJst(ev.startAt)} {isPersonal ? `[個別] ${ev.title}` : ev.title}
                                </button>
                              );
                            })}
                          </div>
                        );
                      })}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>
      </GlassCard>

      {/* 選択日のイベント詳細 */}
      <div ref={selectedCardRef} className="scroll-mt-24">
        <GlassCard className="space-y-3">
          <h3 className="text-lg font-black text-slate-900">
            {Number(selectedYmd.slice(5, 7))}月{Number(selectedYmd.slice(8, 10))}日の予定
          </h3>
          {selectedEvents.length === 0 ? (
            <p className="text-sm font-bold text-slate-600">この日のイベントはありません。</p>
          ) : (
            <ul className="space-y-3">
              {selectedEvents.map((ev) => (
                <li
                  key={ev.id}
                  onClick={() => onSelectEvent?.(ev)}
                  className={`space-y-2 rounded-2xl border p-4 ${
                    ev.type === 'personal' ? 'border-violet-300 bg-violet-50/40' : 'border-slate-200 bg-white/95'
                  } ${onSelectEvent ? 'cursor-pointer hover:border-orange-600' : ''}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-black ${
                          ev.type === 'personal' ? 'bg-violet-100 text-violet-950' : 'bg-sky-100 text-sky-950'
                        }`}
                      >
                        {ev.type === 'personal' ? 'パーソナル（非公開）' : '集団体操'}
                      </span>
                      <span className="text-sm font-extrabold text-sky-900">
                        {formatTimeJst(ev.startAt)} 〜 {formatTimeJst(ev.endAt)}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 text-xs font-extrabold text-slate-800">
                      <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-amber-950">
                        {ev.fee > 0 ? `¥${ev.fee.toLocaleString('ja-JP')}` : '無料'}
                      </span>
                      {ev.type === 'group' && (
                        <span className="flex items-center gap-1 text-slate-700">
                          <Users className="h-3.5 w-3.5" />
                          {ev.reservedCount} / {ev.capacity} 名
                        </span>
                      )}
                    </div>
                  </div>
                  <p className="text-lg font-black text-slate-900">{ev.title}</p>
                  {ev.venue && (
                    <p className="flex items-center gap-1 text-xs font-bold text-slate-700">
                      <MapPin className="h-3.5 w-3.5" />
                      {ev.venue}
                    </p>
                  )}
                  {renderAction && <div onClick={(e) => e.stopPropagation()}>{renderAction(ev)}</div>}
                </li>
              ))}
            </ul>
          )}
        </GlassCard>
      </div>
    </div>
  );
}
