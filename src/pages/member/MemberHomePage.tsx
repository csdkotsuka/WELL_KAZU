import { Activity, Calendar, Check, ExternalLink, Flame, Heart, Printer, Sparkles } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PeriodicEvaluation, TodayChecklist } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { CheckSheetCard } from '../../components/wellness/CheckSheetCard';
import { CheckSheetRotateHint } from '../../components/wellness/CheckSheetTable';
import { DailyConditionCard } from '../../components/wellness/DailyConditionCard';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

export function MemberHomePage() {
  const [data, setData] = useState<TodayChecklist | null>(null);
  const [evals, setEvals] = useState<PeriodicEvaluation[]>([]);
  const [err, setErr] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [justDoneMsg, setJustDoneMsg] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [today, evList] = await Promise.all([
        api.get<TodayChecklist>('/me/today'),
        api.get<PeriodicEvaluation[]>('/me/evaluations').catch(() => [] as PeriodicEvaluation[]),
      ]);
      setData(today);
      setEvals(evList);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveLog(prescriptionId: string, nextIds: string[], painNrs: number | null, totalItems: number) {
    if (!data) return;
    setBusyId(prescriptionId);
    setErr(null);
    try {
      const res = await api.put<{ isCompleted: boolean; streakDays: number }>(
        `/me/logs/${prescriptionId}/${data.date}`,
        { completedItemIds: nextIds, painNrs, comment: null },
      );
      if (res.isCompleted && nextIds.length >= totalItems) {
        setJustDoneMsg(`おつかれさまでした！連続 ${res.streakDays} 日達成！仲間にもお知らせしました。`);
      }
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '記録に失敗しました');
    } finally {
      setBusyId(null);
    }
  }

  if (err) return <ErrorBanner message={err} />;
  if (!data) return <LoadingCard label="今日のメニューを読み込んでいます…" />;

  return (
    <div className="space-y-5">
      {/* ステータスバナー */}
      <div className="grid grid-cols-2 gap-3">
        <GlassCard className="flex items-center gap-3 p-4">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-100 text-amber-900">
            <Flame className="h-7 w-7" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-slate-700">連続達成</p>
            <p className="text-2xl font-black text-slate-900">{data.streakDays} 日</p>
          </div>
        </GlassCard>

        <Link to="/m/community" className="block">
          <GlassCard className="flex h-full items-center gap-3 p-4 transition hover:border-slate-900">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-900">
              <Heart className="h-7 w-7" />
            </div>
            <div>
              <p className="text-xs font-extrabold text-slate-700">仲間からの拍手</p>
              <p className="text-xl font-black text-slate-900">
                {data.unreadCheers > 0 ? `${data.unreadCheers} 件の新着` : 'タイムラインへ'}
              </p>
            </div>
          </GlassCard>
        </Link>
      </div>

      {justDoneMsg && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-3xl border-2 border-emerald-500 bg-emerald-50 p-4 text-lg font-black text-emerald-950"
        >
          <Sparkles className="h-6 w-6 shrink-0" />
          <span>{justDoneMsg}</span>
        </div>
      )}

      {/* 今日の体調チェック */}
      <DailyConditionCard todayDate={data.date} />

      {/* 美尻体操 30日チェック表 */}
      <CheckSheetCard />

      {/* 体力測定・評価結果（日別推移を横並びで表示） */}
      {evals.length > 0 && (
        <GlassCard className="space-y-3">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
              <Activity className="h-6 w-6 text-orange-700" />
              体力測定・評価結果
            </h2>
            <p className="text-sm font-bold text-slate-600">
              測定日ごとの変化を横並びで確認できます。
            </p>
            <CheckSheetRotateHint />
          </div>

          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] border-collapse text-center text-sm">
              <thead>
                <tr className="border-b-2 border-slate-300 text-slate-800">
                  <th className="py-2 pr-3 text-left font-black whitespace-nowrap">測定項目</th>
                  {evals.map((ev) => (
                    <th key={ev.id} className="px-2.5 py-2 font-black whitespace-nowrap">
                      {ev.evalDate.replaceAll('-', '/')}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 font-bold text-slate-900">
                <tr>
                  <td className="py-2 pr-3 text-left whitespace-nowrap">CS-30（立ち座り回数）</td>
                  {evals.map((ev) => (
                    <td key={ev.id} className="px-2.5 py-2 whitespace-nowrap">
                      {ev.cs30 !== null ? `${ev.cs30} 回` : '-'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-left whitespace-nowrap">握力（右 / 左）</td>
                  {evals.map((ev) => (
                    <td key={ev.id} className="px-2.5 py-2 whitespace-nowrap">
                      {ev.gripR !== null || ev.gripL !== null
                        ? `${ev.gripR ?? '-'} / ${ev.gripL ?? '-'} kg`
                        : '-'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-left whitespace-nowrap">片足立ち（右 / 左）</td>
                  {evals.map((ev) => (
                    <td key={ev.id} className="px-2.5 py-2 whitespace-nowrap">
                      {ev.oneLegR !== null || ev.oneLegL !== null
                        ? `${ev.oneLegR ?? '-'} / ${ev.oneLegL ?? '-'} 秒`
                        : '-'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-left whitespace-nowrap">TUG（歩いて戻る時間）</td>
                  {evals.map((ev) => (
                    <td key={ev.id} className="px-2.5 py-2 whitespace-nowrap">
                      {ev.tug !== null ? `${ev.tug} 秒` : '-'}
                    </td>
                  ))}
                </tr>
                <tr>
                  <td className="py-2 pr-3 text-left whitespace-nowrap">指輪っかテスト</td>
                  {evals.map((ev) => (
                    <td key={ev.id} className="px-2.5 py-2 whitespace-nowrap">
                      {ev.ringTest === 'Y' ? '囲める' : ev.ringTest === 'N' ? '囲めない' : '-'}
                    </td>
                  ))}
                </tr>
              </tbody>
            </table>
          </div>
        </GlassCard>
      )}

      {/* 次回イベント */}
      {data.nextEvent && (
        <GlassCard className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <Calendar className="mt-1 h-6 w-6 shrink-0 text-sky-800" />
            <div>
              <p className="text-xs font-extrabold text-sky-900">次回のイベント予約</p>
              <h2 className="text-lg font-black text-slate-900">{data.nextEvent.title}</h2>
              <p className="text-sm font-bold text-slate-700">{formatDateTimeJst(data.nextEvent.startAt)}</p>
            </div>
          </div>
          <Link to="/m/events" className="text-sm font-extrabold text-sky-900 underline">
            詳細を見る
          </Link>
        </GlassCard>
      )}

      {/* 今日の自主トレ（個別処方がある場合のみ表示） */}
      {data.prescriptions.length > 0 &&
        data.prescriptions.map(({ prescription, completedItemIds, isCompleted, painNrs }) => {
          const allIds = prescription.items.map((i) => i.id);
          return (
            <GlassCard key={prescription.id} className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h1 className="text-2xl font-black text-slate-900">{prescription.title}</h1>
                  <p className="text-sm font-bold text-slate-700">担当: {prescription.therapistName}</p>
                </div>
                <Link to={`/print/prescriptions/${prescription.id}`}>
                  <Btn variant="secondary">
                    <Printer className="h-4 w-4" />
                    A4印刷シート
                  </Btn>
                </Link>
              </div>

              <ul className="space-y-3">
                {prescription.items.map((it) => {
                  const done = completedItemIds.includes(it.id);
                  const countText = [
                    it.reps ? `${it.reps}回` : null,
                    it.holdSec ? `${it.holdSec}秒` : null,
                    it.sets ? `${it.sets}セット` : null,
                  ]
                    .filter(Boolean)
                    .join(' × ');
                  return (
                    <li key={it.id} className={`rounded-3xl border-2 p-4 transition ${done ? 'border-emerald-600 bg-emerald-50/90' : 'border-slate-300 bg-white'}`}>
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1.5">
                          <h2 className="text-xl font-black text-slate-900">{it.exercise.name}</h2>
                          {countText && <p className="text-base font-extrabold text-sky-900">{countText}</p>}
                          <ol className="list-decimal space-y-1 pl-5 text-base font-bold text-slate-800">
                            {it.exercise.steps.map((s, idx) => (
                              <li key={idx}>{s}</li>
                            ))}
                          </ol>
                          {(it.note || it.exercise.cautions) && (
                            <p className="rounded-xl bg-amber-50 px-3 py-1.5 text-sm font-extrabold text-amber-950">
                              注意：{it.note || it.exercise.cautions}
                            </p>
                          )}
                          {it.exercise.videoUrl && (
                            <a
                              href={it.exercise.videoUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex min-h-11 items-center gap-1.5 text-base font-extrabold text-sky-900 underline"
                            >
                              <ExternalLink className="h-4 w-4" />
                              お手本動画を見る
                            </a>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={busyId === prescription.id}
                          aria-pressed={done}
                          onClick={() => {
                            const next = done
                              ? completedItemIds.filter((x) => x !== it.id)
                              : [...completedItemIds, it.id];
                            void saveLog(prescription.id, next, painNrs, allIds.length);
                          }}
                          className={`flex min-h-16 min-w-24 shrink-0 flex-col items-center justify-center rounded-2xl border-2 px-3 font-black transition ${
                            done
                              ? 'border-emerald-700 bg-emerald-700 text-white'
                              : 'border-slate-900 bg-white text-slate-900'
                          }`}
                        >
                          <Check className="h-6 w-6" />
                          <span className="text-sm">{done ? 'できた' : 'チェック'}</span>
                        </button>
                      </div>
                    </li>
                  );
                })}
              </ul>

              {/* 痛みの記録 */}
              <div className="rounded-2xl bg-white/90 p-3">
                <p className="mb-2 text-sm font-extrabold text-slate-800">今日の痛み（0=なし 〜 10=強い）</p>
                <div className="flex flex-wrap gap-1.5">
                  {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                    <button
                      key={n}
                      type="button"
                      onClick={() => void saveLog(prescription.id, completedItemIds, n, allIds.length)}
                      className={`h-11 w-11 rounded-xl text-base font-black ${
                        painNrs === n ? 'bg-slate-900 text-white' : 'border border-slate-300 bg-white text-slate-900'
                      }`}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>

              {!isCompleted ? (
                <Btn
                  senior
                  disabled={busyId === prescription.id}
                  onClick={() => void saveLog(prescription.id, allIds, painNrs, allIds.length)}
                  className="w-full"
                >
                  <Check className="h-6 w-6" />
                  今日の自主トレをすべて完了する！
                </Btn>
              ) : (
                <div className="rounded-2xl bg-emerald-100 p-4 text-center text-lg font-black text-emerald-950">
                  今日の自主トレは完了しました！👏
                </div>
              )}
            </GlassCard>
          );
        })}
    </div>
  );
}
