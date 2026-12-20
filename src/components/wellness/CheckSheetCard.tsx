import { Calendar, Check, Gift, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CHECK_SHEET_EXERCISES,
  CHECK_SHEET_MILESTONES,
  type CheckSheetItemId,
} from '../../../shared/constants';
import type { CheckSheetData, CheckSheetEntry } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard } from '../ui';
import { ApiClientError, api } from '../../lib/api';

function todayJstStr(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

function shortDate(iso: string | null | undefined): string {
  if (!iso || iso.length < 10) return '';
  const m = Number(iso.slice(5, 7));
  const d = Number(iso.slice(8, 10));
  return `${m}/${d}`;
}

export function CheckSheetCard() {
  const [data, setData] = useState<CheckSheetData | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [selectedDate, setSelectedDate] = useState<string>(() => todayJstStr());
  const [goalText, setGoalText] = useState('');
  const [goalSaved, setGoalSaved] = useState(false);
  const [savingDay, setSavingDay] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<CheckSheetData>('/me/check-sheet');
      setData(res);
      setGoalText(res.goalText);
      const maxRecorded = res.entries.reduce((max, e) => (e.items.length > 0 ? Math.max(max, e.dayNumber) : max), 0);
      const nextDay = Math.min(30, maxRecorded + 1);
      setSelectedDay(nextDay);
      const found = res.entries.find((e) => e.dayNumber === nextDay);
      setSelectedDate(found?.checkedDate ?? todayJstStr());
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'チェック表の読み込みに失敗しました');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  if (!data) return null;

  const entryMap = new Map<number, CheckSheetEntry>();
  for (const e of data.entries) {
    entryMap.set(e.dayNumber, e);
  }

  // 記録済みの最大日目 + 1 までを押せるようにする（過去の修正＋次の1日のみ有効）
  const maxRecordedDay = data.entries.reduce((max, e) => (e.items.length > 0 ? Math.max(max, e.dayNumber) : max), 0);
  const maxEnabledDay = Math.min(30, maxRecordedDay + 1);

  const currentEntry = entryMap.get(selectedDay);
  const currentItems = currentEntry?.items ?? [];
  const qualifiedDays = data.entries.filter((e) => e.items.length >= 2).length;
  const milestoneMsg = CHECK_SHEET_MILESTONES[selectedDay];

  function selectDay(day: number) {
    setSelectedDay(day);
    const ent = entryMap.get(day);
    setSelectedDate(ent?.checkedDate ?? todayJstStr());
  }

  async function saveDay(items: CheckSheetItemId[], dateStr: string) {
    if (savingDay || !data) return;
    setSavingDay(true);
    setErr(null);
    try {
      const saved = await api.put<CheckSheetEntry>(`/me/check-sheet/day/${selectedDay}`, {
        checkedDate: dateStr || null,
        items,
      });
      setData((prev) => {
        if (!prev) return prev;
        const others = prev.entries.filter((e) => e.dayNumber !== selectedDay);
        return {
          ...prev,
          entries: [...others, saved].sort((a, b) => a.dayNumber - b.dayNumber),
        };
      });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setSavingDay(false);
    }
  }

  async function toggleExercise(itemId: CheckSheetItemId) {
    const nextItems = currentItems.includes(itemId)
      ? currentItems.filter((x) => x !== itemId)
      : [...currentItems, itemId];
    await saveDay(nextItems, selectedDate);
  }

  async function onDateChange(nextDate: string) {
    setSelectedDate(nextDate);
    if (currentItems.length > 0) {
      await saveDay(currentItems, nextDate);
    }
  }

  async function saveGoal(e: FormEvent) {
    e.preventDefault();
    setGoalSaved(false);
    setErr(null);
    try {
      const res = await api.put<{ goalText: string }>('/me/check-sheet/goal', { goalText });
      setGoalText(res.goalText);
      setGoalSaved(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '目標の保存に失敗しました');
    }
  }

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-xl font-black text-slate-900">美尻体操 チェック表（30日）</h2>
          <p className="mt-0.5 text-base font-bold text-slate-700">
            運動をした項目をタップして「○」をつけましょう。
          </p>
        </div>
        <span className="rounded-full bg-rose-100 px-3.5 py-1.5 text-base font-black text-rose-900">
          2種目以上: {qualifiedDays} / 30日
        </span>
      </div>

      <div className="flex items-start gap-2.5 rounded-2xl border border-rose-200 bg-rose-50/90 p-3.5 text-base font-bold text-rose-950">
        <Gift className="mt-0.5 h-5 w-5 shrink-0 text-rose-700" />
        <span>
          2つ以上の運動を毎日続けると、大塚トレーナーによる『特別パーソナルレッスン1回（15分）』プレゼント！
        </span>
      </div>

      <ErrorBanner message={err} />

      {/* 1〜30日目の選択グリッド（記録済み＋次の1日だけ有効） */}
      <div className="space-y-2">
        <p className="text-base font-extrabold text-slate-800">何日目ですか？（過去の日も修正できます）</p>
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {Array.from({ length: 30 }, (_, idx) => idx + 1).map((day) => {
            const ent = entryMap.get(day);
            const cnt = ent?.items.length ?? 0;
            const dateLabel = shortDate(ent?.checkedDate);
            const isSelected = day === selectedDay;
            const enabled = day <= maxEnabledDay || cnt > 0;
            return (
              <button
                key={day}
                type="button"
                disabled={!enabled}
                onClick={() => selectDay(day)}
                className={`flex min-h-14 flex-col items-center justify-center rounded-xl border-2 px-0.5 py-1 text-sm font-black transition ${
                  !enabled
                    ? 'cursor-not-allowed border-slate-200/70 bg-slate-100/70 text-slate-400'
                    : isSelected
                      ? 'border-sky-700 bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm'
                      : cnt >= 2
                        ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                        : cnt === 1
                          ? 'border-amber-300 bg-amber-50 text-amber-950'
                          : 'border-slate-300 bg-white text-slate-900'
                }`}
              >
                <span>{day}日</span>
                {dateLabel ? (
                  <span className={`text-[11px] leading-tight ${isSelected ? 'text-white/95' : 'text-slate-700'}`}>
                    {dateLabel}
                  </span>
                ) : cnt > 0 ? (
                  <span className={`text-xs leading-none ${isSelected ? 'text-white' : 'text-emerald-800'}`}>
                    {cnt >= 2 ? '◎' : '○'}
                  </span>
                ) : null}
              </button>
            );
          })}
        </div>
      </div>

      {/* 選択中の日の日付入力＋4種目チェック */}
      <div className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-lg font-black text-slate-900">{selectedDay}日目</span>
            {currentItems.length >= 2 && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-sm font-black text-emerald-950">
                <Sparkles className="h-4 w-4" />
                2種目以上クリア！
              </span>
            )}
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <label
              htmlFor="cs-date"
              className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap text-sm font-extrabold text-slate-700"
            >
              <Calendar className="h-4 w-4 shrink-0" />
              実施日
            </label>
            <input
              id="cs-date"
              type="date"
              value={selectedDate}
              onChange={(e) => void onDateChange(e.target.value)}
              className="w-auto min-w-36 rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-base font-bold text-slate-900"
            />
          </div>
        </div>

        {milestoneMsg && (
          <p className="rounded-xl bg-amber-50 px-3 py-2 text-base font-black text-amber-950">
            ★ {selectedDay}日目の節目：{milestoneMsg}
          </p>
        )}

        <div className="grid gap-2.5 sm:grid-cols-2">
          {CHECK_SHEET_EXERCISES.map((ex) => {
            const done = currentItems.includes(ex.id);
            return (
              <button
                key={ex.id}
                type="button"
                disabled={savingDay}
                onClick={() => void toggleExercise(ex.id)}
                className={`flex min-h-16 items-center justify-between gap-3 rounded-2xl border-2 px-4 py-3 text-left transition ${
                  done
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-950'
                    : 'border-slate-300 bg-white text-slate-900 hover:border-sky-600'
                }`}
              >
                <span className="text-lg font-black">
                  {ex.num}. {ex.label}
                </span>
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-2 text-xl font-black ${
                    done
                      ? 'border-emerald-600 bg-emerald-600 text-white'
                      : 'border-slate-300 bg-slate-50 text-slate-400'
                  }`}
                >
                  {done ? <Check className="h-6 w-6" /> : '○'}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* 30日後の目標 */}
      <form onSubmit={(e) => void saveGoal(e)} className="space-y-2 border-t border-slate-200 pt-3">
        <label htmlFor="cs-goal" className="block text-base font-extrabold text-slate-800">
          30日後の目標
        </label>
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            id="cs-goal"
            value={goalText}
            onChange={(e) => {
              setGoalText(e.target.value);
              setGoalSaved(false);
            }}
            placeholder="例: 階段を楽に上れるようになる！"
            className="min-w-0 flex-1 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900"
          />
          <Btn type="submit" variant="secondary" className="shrink-0">
            目標を保存
          </Btn>
        </div>
        {goalSaved && <p className="text-sm font-black text-emerald-800">目標を保存しました！</p>}
      </form>
    </GlassCard>
  );
}
