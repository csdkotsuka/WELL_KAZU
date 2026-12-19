import { Activity, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CONDITION_OPTIONS } from '../../../shared/constants';
import type { DailyConditionLog, PeriodicEvaluation } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, Modal } from '../ui';
import { ApiClientError, api } from '../../lib/api';

function numOrNull(val: string): number | null {
  if (val.trim() === '') return null;
  const n = Number(val);
  return Number.isFinite(n) ? n : null;
}

export function PeriodicEvalSection({ memberId }: { memberId: string }) {
  const [evals, setEvals] = useState<PeriodicEvaluation[]>([]);
  const [conditions, setConditions] = useState<DailyConditionLog[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [evalDate, setEvalDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cs30, setCs30] = useState('');
  const [gripR, setGripR] = useState('');
  const [gripL, setGripL] = useState('');
  const [oneLegR, setOneLegR] = useState('');
  const [oneLegL, setOneLegL] = useState('');
  const [tug, setTug] = useState('');
  const [ringTest, setRingTest] = useState<'' | 'Y' | 'N'>('');
  const [advice, setAdvice] = useState('');
  const [nextGoal, setNextGoal] = useState('');

  const load = useCallback(async () => {
    try {
      const [evList, condList] = await Promise.all([
        api.get<PeriodicEvaluation[]>(`/members/${memberId}/evaluations`),
        api.get<DailyConditionLog[]>(`/members/${memberId}/conditions`),
      ]);
      setEvals(evList);
      setConditions(condList);
    } catch {
      // 読み込み失敗は静かに無視（既存タイムライン等を妨げない）
    }
  }, [memberId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      await api.post(`/members/${memberId}/evaluations`, {
        evalDate,
        cs30: numOrNull(cs30) !== null ? Math.round(Number(cs30)) : null,
        gripR: numOrNull(gripR),
        gripL: numOrNull(gripL),
        oneLegR: numOrNull(oneLegR),
        oneLegL: numOrNull(oneLegL),
        tug: numOrNull(tug),
        ringTest: ringTest === '' ? null : ringTest,
        advice: advice.trim() || null,
        nextGoal: nextGoal.trim() || null,
      });
      setModalOpen(false);
      setCs30('');
      setGripR('');
      setGripL('');
      setOneLegR('');
      setOneLegL('');
      setTug('');
      setRingTest('');
      setAdvice('');
      setNextGoal('');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onDelete(evalId: string) {
    await api.del(`/evaluations/${evalId}`);
    await load();
  }

  return (
    <div className="space-y-4">
      {/* 定期評価（体力測定） */}
      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <Activity className="h-5 w-5 text-emerald-700" />
            定期評価（体力測定・Cheer）
          </h2>
          <Btn onClick={() => setModalOpen(true)}>
            <Plus className="h-4 w-4" />
            測定を追加
          </Btn>
        </div>

        <ErrorBanner message={err} />

        {evals.length === 0 ? (
          <p className="text-sm font-bold text-slate-600">まだ定期評価の記録がありません。</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[540px] text-left text-sm">
              <thead>
                <tr className="border-b border-slate-300 text-xs font-black text-slate-700">
                  <th className="py-2 pr-2">評価日</th>
                  <th className="py-2 pr-2">CS-30(回)</th>
                  <th className="py-2 pr-2">握力 右/左(kg)</th>
                  <th className="py-2 pr-2">片脚立位 右/左(秒)</th>
                  <th className="py-2 pr-2">TUG(秒)</th>
                  <th className="py-2 pr-2">指輪っか</th>
                  <th className="py-2 pr-2">目標</th>
                  <th className="py-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-bold text-slate-900">
                {evals.map((ev) => (
                  <tr key={ev.id}>
                    <td className="py-2.5 pr-2 whitespace-nowrap">{ev.evalDate}</td>
                    <td className="py-2.5 pr-2">{ev.cs30 ?? '-'}</td>
                    <td className="py-2.5 pr-2">
                      {ev.gripR ?? '-'} / {ev.gripL ?? '-'}
                    </td>
                    <td className="py-2.5 pr-2">
                      {ev.oneLegR ?? '-'} / {ev.oneLegL ?? '-'}
                    </td>
                    <td className="py-2.5 pr-2">{ev.tug ?? '-'}</td>
                    <td className="py-2.5 pr-2 whitespace-nowrap">
                      {ev.ringTest === 'Y' ? '○ つく' : ev.ringTest === 'N' ? '× つかない' : '-'}
                    </td>
                    <td className="py-2.5 pr-2 text-xs text-slate-700">{ev.nextGoal ?? ev.advice ?? '-'}</td>
                    <td className="py-2.5 text-right">
                      <button
                        type="button"
                        aria-label="評価を削除"
                        onClick={() => void onDelete(ev.id)}
                        className="rounded-lg p-1.5 text-rose-700 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>

      {/* 日次コンディション履歴（直近7件） */}
      {conditions.length > 0 && (
        <GlassCard className="space-y-2">
          <h2 className="text-base font-black text-slate-900">直近の体調記録（本人入力）</h2>
          <div className="grid gap-2 sm:grid-cols-2">
            {conditions.slice(0, 6).map((c) => {
              const opt = CONDITION_OPTIONS.find((o) => o.value === c.condition);
              return (
                <div key={c.id} className="rounded-2xl border border-slate-200 bg-white/90 p-3 text-sm font-bold">
                  <div className="flex items-center justify-between">
                    <span className="font-black text-slate-900">
                      {c.logDate} {opt ? `${opt.emoji} ${opt.label}` : ''}
                    </span>
                    <span className="text-xs text-slate-600">{c.weather ?? ''}</span>
                  </div>
                  <p className="mt-1 text-xs text-slate-700">
                    疲れ: {c.fatigue ?? '-'}/10 ・ 痛み: {c.painNrs ?? '-'}/10
                    {c.steps !== null ? ` ・ ${c.steps.toLocaleString()}歩` : ''}
                  </p>
                  {c.memo && <p className="mt-1 text-xs text-slate-800">{c.memo}</p>}
                </div>
              );
            })}
          </div>
        </GlassCard>
      )}

      {/* 登録モーダル */}
      <Modal open={modalOpen} title="定期評価（体力測定）を記録" onClose={() => setModalOpen(false)}>
        <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3 text-left">
          <div>
            <label htmlFor="pe-date" className="mb-1 block text-xs font-extrabold text-slate-800">
              評価日
            </label>
            <input
              id="pe-date"
              type="date"
              required
              value={evalDate}
              onChange={(e) => setEvalDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            <div>
              <label htmlFor="pe-cs30" className="mb-1 block text-xs font-extrabold text-slate-800">
                CS-30（30秒立ち上がり・回）
              </label>
              <input
                id="pe-cs30"
                type="number"
                value={cs30}
                onChange={(e) => setCs30(e.target.value)}
                placeholder="例: 14"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="pe-tug" className="mb-1 block text-xs font-extrabold text-slate-800">
                TUG（秒）
              </label>
              <input
                id="pe-tug"
                type="number"
                step="0.1"
                value={tug}
                onChange={(e) => setTug(e.target.value)}
                placeholder="例: 8.5"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="pe-gr" className="mb-1 block text-xs font-extrabold text-slate-800">
                握力 右（kg）
              </label>
              <input
                id="pe-gr"
                type="number"
                step="0.1"
                value={gripR}
                onChange={(e) => setGripR(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="pe-gl" className="mb-1 block text-xs font-extrabold text-slate-800">
                握力 左（kg）
              </label>
              <input
                id="pe-gl"
                type="number"
                step="0.1"
                value={gripL}
                onChange={(e) => setGripL(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="pe-olr" className="mb-1 block text-xs font-extrabold text-slate-800">
                片脚立位 右（秒）
              </label>
              <input
                id="pe-olr"
                type="number"
                step="0.1"
                value={oneLegR}
                onChange={(e) => setOneLegR(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
            <div>
              <label htmlFor="pe-oll" className="mb-1 block text-xs font-extrabold text-slate-800">
                片脚立位 左（秒）
              </label>
              <input
                id="pe-oll"
                type="number"
                step="0.1"
                value={oneLegL}
                onChange={(e) => setOneLegL(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
              />
            </div>
          </div>

          <div>
            <label htmlFor="pe-ring" className="mb-1 block text-xs font-extrabold text-slate-800">
              指輪っかテスト（ふくらはぎ）
            </label>
            <select
              id="pe-ring"
              value={ringTest}
              onChange={(e) => {
                const v = e.target.value;
                if (v === '' || v === 'Y' || v === 'N') setRingTest(v);
              }}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
            >
              <option value="">未測定</option>
              <option value="Y">○ つく（Y：隙間あり・ちょうど）</option>
              <option value="N">× つかない（N：囲めない・筋肉量良好）</option>
            </select>
          </div>

          <div>
            <label htmlFor="pe-goal" className="mb-1 block text-xs font-extrabold text-slate-800">
              次回目標
            </label>
            <input
              id="pe-goal"
              value={nextGoal}
              onChange={(e) => setNextGoal(e.target.value)}
              placeholder="例: CS-30 を 16回以上にする"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <div>
            <label htmlFor="pe-advice" className="mb-1 block text-xs font-extrabold text-slate-800">
              所見・アドバイス
            </label>
            <textarea
              id="pe-advice"
              rows={2}
              value={advice}
              onChange={(e) => setAdvice(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-bold"
            />
          </div>

          <Btn type="submit" disabled={busy} className="w-full">
            {busy ? '保存中…' : '定期評価を保存する'}
          </Btn>
        </form>
      </Modal>
    </div>
  );
}
