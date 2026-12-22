import { Calendar, Check, ChevronDown, ChevronLeft, ChevronRight, ChevronUp, Gift, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CHECK_SHEET_EXERCISES,
  CHECK_SHEET_MILESTONES,
  type CheckSheetItemId,
} from '../../../shared/constants';
import type { CheckSheetData, CheckSheetEntry } from '../../../shared/types';
import { ApiClientError, api } from '../../lib/api';
import { Btn, ErrorBanner, GlassCard } from '../ui';
import { CheckSheetMatrix } from './CheckSheetTable';

function todayJstStr(): string {
  return new Date(Date.now() + 9 * 3600_000).toISOString().slice(0, 10);
}

export function CheckSheetCard() {
  const today = todayJstStr();
  const [data, setData] = useState<CheckSheetData | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [selectedDate, setSelectedDate] = useState<string>(today);
  const [goalText, setGoalText] = useState('');
  const [goalSaved, setGoalSaved] = useState(false);
  const [savingDay, setSavingDay] = useState(false);
  const [showTable, setShowTable] = useState(false);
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
      const initialDate = found?.checkedDate && found.checkedDate <= today ? found.checkedDate : today;
      setSelectedDate(initialDate);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'チェック表の読み込みに失敗しました');
    }
  }, [today]);

  useEffect(() => {
    void load();
  }, [load]);

  if (!data) return null;

  const entryMap = new Map<number, CheckSheetEntry>();
  for (const e of data.entries) {
    entryMap.set(e.dayNumber, e);
  }

  // 記録済みの最大日目 + 1 まで移動可能（未来の日付は選択不可）
  const maxRecordedDay = data.entries.reduce((max, e) => (e.items.length > 0 ? Math.max(max, e.dayNumber) : max), 0);
  const maxEnabledDay = Math.min(30, maxRecordedDay + 1);

  const currentEntry = entryMap.get(selectedDay);
  const currentItems = currentEntry?.items ?? [];
  const qualifiedDays = data.entries.filter((e) => e.items.length >= 2).length;
  const milestoneMsg = CHECK_SHEET_MILESTONES[selectedDay];

  function selectDay(day: number) {
    if (day < 1 || day > maxEnabledDay) return;
    setSelectedDay(day);
    setErr(null);
    const ent = entryMap.get(day);
    const d = ent?.checkedDate && ent.checkedDate <= today ? ent.checkedDate : today;
    setSelectedDate(d);
  }

  async function saveDay(items: CheckSheetItemId[], dateStr: string) {
    if (savingDay || !data) return;
    const clampedDate = dateStr && dateStr > today ? today : dateStr;
    if (dateStr && dateStr > today) {
      setErr('未来の日付は選択できません。');
      return;
    }
    setSavingDay(true);
    setErr(null);
    try {
      const saved = await api.put<CheckSheetEntry>(`/me/check-sheet/day/${selectedDay}`, {
        checkedDate: clampedDate || null,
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
    if (nextDate > today) {
      setErr('未来の日付は選択できません。');
      setSelectedDate(today);
      return;
    }
    setErr(null);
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
          <h2 className="text-xl font-black text-slate-900">美尻体操 チェック表</h2>
          <p className="mt-0.5 text-base font-bold text-slate-700">
            やった項目をタップしてチェックしましょう。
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

      {/* シンプル画面：何日目か・実施日（未来日不可）・やった項目のチェックのみ */}
      <div className="space-y-4 rounded-2xl border border-slate-200 bg-white/90 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-label="前の日目へ"
              disabled={selectedDay <= 1}
              onClick={() => selectDay(selectedDay - 1)}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-300 bg-white text-slate-900 disabled:opacity-35"
            >
              <ChevronLeft className="h-6 w-6" />
            </button>
            <div className="min-w-24 text-center">
              <span className="block text-2xl font-black text-slate-900">{selectedDay}日目</span>
              <span className="block text-xs font-bold text-slate-600">/ 30日間</span>
            </div>
            <button
              type="button"
              aria-label="次の日目へ"
              disabled={selectedDay >= maxEnabledDay}
              onClick={() => selectDay(selectedDay + 1)}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-300 bg-white text-slate-900 disabled:opacity-35"
            >
              <ChevronRight className="h-6 w-6" />
            </button>
          </div>

          <div className="flex shrink-0 items-center gap-2">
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
              max={today}
              value={selectedDate}
              onChange={(e) => void onDateChange(e.target.value)}
              className="box-border block w-auto min-w-36 max-w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
            />
          </div>
        </div>

        {currentItems.length >= 2 && (
          <div className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-100 px-3 py-2 text-base font-black text-emerald-950">
            <Sparkles className="h-5 w-5" />
            2種目以上クリア！
          </div>
        )}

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
                    : 'border-slate-300 bg-white text-slate-900 hover:border-orange-600'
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

      {/* 管理者と同じ形式の30日一覧表（開閉式） */}
      <div className="space-y-2 border-t border-slate-200 pt-3">
        <button
          type="button"
          onClick={() => setShowTable((v) => !v)}
          className="flex min-h-12 w-full items-center justify-between rounded-2xl border border-slate-300 bg-white/90 px-4 text-base font-extrabold text-slate-900 hover:bg-white"
        >
          <span>これまでの記録一覧を見る</span>
          {showTable ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
        </button>
        {showTable && (
          <div className="rounded-2xl border border-slate-200 bg-white/90 p-3">
            <CheckSheetMatrix entries={data.entries} highlightDay={selectedDay} />
          </div>
        )}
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
