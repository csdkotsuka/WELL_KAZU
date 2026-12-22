import { Activity, CheckCircle2, CloudSun } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CONDITION_OPTIONS, WEATHER_OPTIONS } from '../../../shared/constants';
import type { DailyConditionLog } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard } from '../ui';
import { ApiClientError, api } from '../../lib/api';

export function DailyConditionCard({ todayDate }: { todayDate: string }) {
  const [logs, setLogs] = useState<DailyConditionLog[]>([]);
  const [condition, setCondition] = useState<number | null>(4);
  const [weather, setWeather] = useState<string | null>(null);
  const [fatigue, setFatigue] = useState<number | null>(3);
  const [painNrs, setPainNrs] = useState<number | null>(0);
  const [steps, setSteps] = useState('');
  const [memo, setMemo] = useState('');
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      const list = await api.get<DailyConditionLog[]>('/me/conditions');
      setLogs(list);
      const todayLog = list.find((l) => l.logDate === todayDate);
      if (todayLog) {
        setCondition(todayLog.condition);
        setWeather(todayLog.weather);
        setFatigue(todayLog.fatigue);
        setPainNrs(todayLog.painNrs);
        setSteps(todayLog.steps !== null ? String(todayLog.steps) : '');
        setMemo(todayLog.memo ?? '');
      }
    } catch {
      // 未登録・通信エラー時は入力フォームのみ表示
    }
  }, [todayDate]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSavedMsg(null);
    setBusy(true);
    try {
      const stepsNum = steps.trim() === '' ? null : Number(steps);
      await api.put<DailyConditionLog>(`/me/conditions/${todayDate}`, {
        condition,
        weather,
        fatigue,
        painNrs,
        steps: stepsNum !== null && Number.isFinite(stepsNum) ? Math.round(stepsNum) : null,
        memo: memo.trim() || null,
      });
      setSavedMsg('今日の体調を記録しました！');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  const recentLogs = logs.slice(0, 7).reverse();

  return (
    <GlassCard className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
          <Activity className="h-6 w-6 text-emerald-700" />
          今日の体調チェック
        </h2>
        <span className="text-sm font-extrabold text-slate-700">{todayDate}</span>
      </div>

      <ErrorBanner message={err} />

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
        {/* 体調5段階 */}
        <div>
          <p className="mb-2 text-base font-extrabold text-slate-800">今日の気分・体調</p>
          <div className="grid grid-cols-5 gap-1.5">
            {CONDITION_OPTIONS.map((opt) => {
              const selected = condition === opt.value;
              return (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCondition(opt.value)}
                  className={`flex min-h-16 flex-col items-center justify-center rounded-2xl border-2 p-1 text-xs font-extrabold transition ${
                    selected ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  <span className="text-2xl leading-none" aria-hidden="true">
                    {opt.emoji}
                  </span>
                  <span className="mt-1">{opt.label}</span>
                </button>
              );
            })}
          </div>
        </div>

        {/* 天気 */}
        <div className="space-y-2">
          <p className="flex items-center gap-1.5 text-base font-extrabold text-slate-800">
            <CloudSun className="h-5 w-5 text-sky-700" />
            天気・気候
          </p>
          <div className="flex flex-wrap gap-2">
            {WEATHER_OPTIONS.map((w) => {
              const selected = weather === w;
              return (
                <button
                  key={w}
                  type="button"
                  onClick={() => setWeather(selected ? null : w)}
                  className={`min-h-11 rounded-full border-2 px-4 py-1.5 text-sm font-extrabold transition ${
                    selected
                      ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  {w}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => {
                if (weather !== null && (WEATHER_OPTIONS as readonly string[]).includes(weather)) {
                  setWeather('');
                } else if (weather === null) {
                  setWeather('');
                } else {
                  setWeather(null);
                }
              }}
              className={`min-h-11 rounded-full border-2 px-4 py-1.5 text-sm font-extrabold transition ${
                weather !== null && !(WEATHER_OPTIONS as readonly string[]).includes(weather)
                  ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                  : 'border-dashed border-slate-400 bg-white text-slate-900'
              }`}
            >
              その他（手入力）
            </button>
          </div>
          {weather !== null && !(WEATHER_OPTIONS as readonly string[]).includes(weather) && (
            <input
              type="text"
              value={weather}
              onChange={(e) => setWeather(e.target.value)}
              placeholder="例：台風、黄砂、蒸し暑い、霧 など"
              maxLength={40}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
            />
          )}
        </div>

        {/* 疲労度・痛み・歩数 */}
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl bg-white/90 p-3">
            <label htmlFor="dc-fatigue" className="block text-sm font-extrabold text-slate-800">
              疲れ具合: {fatigue ?? '-'} / 10
            </label>
            <input
              id="dc-fatigue"
              type="range"
              min={0}
              max={10}
              value={fatigue ?? 0}
              onChange={(e) => setFatigue(Number(e.target.value))}
              className="mt-2 w-full accent-slate-900"
            />
          </div>

          <div className="rounded-2xl bg-white/90 p-3">
            <label htmlFor="dc-pain" className="block text-sm font-extrabold text-slate-800">
              痛み（NRS）: {painNrs ?? '-'} / 10
            </label>
            <input
              id="dc-pain"
              type="range"
              min={0}
              max={10}
              value={painNrs ?? 0}
              onChange={(e) => setPainNrs(Number(e.target.value))}
              className="mt-2 w-full accent-rose-700"
            />
          </div>

          <div className="rounded-2xl bg-white/90 p-3">
            <label htmlFor="dc-steps" className="block text-sm font-extrabold text-slate-800">
              歩数（任意）
            </label>
            <input
              id="dc-steps"
              type="number"
              min={0}
              max={100000}
              inputMode="numeric"
              value={steps}
              onChange={(e) => setSteps(e.target.value)}
              placeholder="例: 4500"
              className="mt-1 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
            />
          </div>
        </div>

        {/* ひとことメモ */}
        <div>
          <label htmlFor="dc-memo" className="mb-1 block text-base font-extrabold text-slate-800">
            ひとことメモ
          </label>
          <input
            id="dc-memo"
            type="text"
            value={memo}
            onChange={(e) => setMemo(e.target.value)}
            placeholder="よく眠れた、朝はひざが少しこわばった…など"
            className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
          />
        </div>

        <Btn type="submit" senior disabled={busy} className="w-full">
          {busy ? '保存中…' : '今日の体調を保存する'}
        </Btn>

        {savedMsg && (
          <p className="flex items-center justify-center gap-1.5 rounded-2xl bg-emerald-100 p-3 text-base font-black text-emerald-950">
            <CheckCircle2 className="h-5 w-5" />
            {savedMsg}
          </p>
        )}
      </form>

      {/* 直近7日の推移（簡易バー） */}
      {recentLogs.length > 0 && (
        <div className="rounded-2xl border border-slate-200 bg-white/90 p-3">
          <p className="mb-2 text-sm font-extrabold text-slate-800">最近の体調推移（直近 {recentLogs.length} 日）</p>
          <div className="grid grid-cols-7 gap-1.5 text-center">
            {recentLogs.map((l) => {
              const opt = CONDITION_OPTIONS.find((o) => o.value === l.condition);
              return (
                <div key={l.id} className="rounded-xl bg-slate-50 p-1.5">
                  <span className="block text-xl" aria-hidden="true">
                    {opt?.emoji ?? '・'}
                  </span>
                  <span className="block text-xs font-bold text-slate-700">{l.logDate.slice(5).replace('-', '/')}</span>
                  <span className="block text-xs font-extrabold text-rose-800">
                    {l.painNrs !== null ? `痛${l.painNrs}` : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </GlassCard>
  );
}
