import { Check, Gift, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CHECK_SHEET_EXERCISES,
  CHECK_SHEET_MILESTONES,
  type CheckSheetItemId,
} from '../../../shared/constants';
import type { CheckSheetData, CheckSheetEntry } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard } from '../ui';
import { ApiClientError, api } from '../../lib/api';

export function CheckSheetCard() {
  const [data, setData] = useState<CheckSheetData | null>(null);
  const [selectedDay, setSelectedDay] = useState<number>(1);
  const [goalText, setGoalText] = useState('');
  const [goalSaved, setGoalSaved] = useState(false);
  const [savingDay, setSavingDay] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const res = await api.get<CheckSheetData>('/me/check-sheet');
      setData(res);
      setGoalText(res.goalText);
      // まだ記録がない最初の日を初期選択にする（全30日埋まっていれば30）
      const recordedDays = new Set(res.entries.filter((e) => e.items.length > 0).map((e) => e.dayNumber));
      let nextDay = 1;
      for (let d = 1; d <= 30; d++) {
        if (!recordedDays.has(d)) {
          nextDay = d;
          break;
        }
        nextDay = d;
      }
      setSelectedDay(nextDay);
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

  const currentEntry = entryMap.get(selectedDay);
  const currentItems = currentEntry?.items ?? [];
  const qualifiedDays = data.entries.filter((e) => e.items.length >= 2).length;
  const milestoneMsg = CHECK_SHEET_MILESTONES[selectedDay];

  async function toggleExercise(itemId: CheckSheetItemId) {
    if (savingDay || !data) return;
    const nextItems = currentItems.includes(itemId)
      ? currentItems.filter((x) => x !== itemId)
      : [...currentItems, itemId];

    setSavingDay(true);
    setErr(null);
    try {
      const saved = await api.put<CheckSheetEntry>(`/me/check-sheet/day/${selectedDay}`, {
        items: nextItems,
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

      {/* 1〜30日目の選択グリッド */}
      <div className="space-y-2">
        <p className="text-base font-extrabold text-slate-800">何日目ですか？（タップで切り替え）</p>
        <div className="grid grid-cols-6 gap-1.5 sm:grid-cols-10">
          {Array.from({ length: 30 }, (_, idx) => idx + 1).map((day) => {
            const ent = entryMap.get(day);
            const cnt = ent?.items.length ?? 0;
            const isSelected = day === selectedDay;
            const isMilestone = day in CHECK_SHEET_MILESTONES;
            return (
              <button
                key={day}
                type="button"
                onClick={() => setSelectedDay(day)}
                className={`relative flex min-h-12 flex-col items-center justify-center rounded-xl border-2 text-base font-black transition ${
                  isSelected
                    ? 'border-sky-700 bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm'
                    : cnt >= 2
                      ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                      : cnt === 1
                        ? 'border-amber-300 bg-amber-50 text-amber-950'
                        : isMilestone
                          ? 'border-rose-200 bg-rose-50/60 text-slate-900'
                          : 'border-slate-200 bg-white text-slate-800'
                }`}
              >
                <span>{day}</span>
                {cnt > 0 && (
                  <span className={`text-xs leading-none ${isSelected ? 'text-white' : 'text-emerald-800'}`}>
                    {cnt >= 2 ? '◎' : '○'}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 選択中の日の4種目チェック */}
      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-white/85 p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-lg font-black text-slate-900">
            {selectedDay}日目
            {currentEntry?.checkedDate ? `（${currentEntry.checkedDate.slice(5).replace('-', '/')}）` : ''}
          </p>
          {currentItems.length >= 2 && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-3 py-1 text-sm font-black text-emerald-950">
              <Sparkles className="h-4 w-4" />
              2種目以上クリア！
            </span>
          )}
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
