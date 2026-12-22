import { Activity, Calendar, Flame, Heart } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { PeriodicEvaluation, TodayChecklist } from '../../../shared/types';
import { ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { CheckSheetCard } from '../../components/wellness/CheckSheetCard';
import { CheckSheetRotateHint } from '../../components/wellness/CheckSheetTable';
import { DailyConditionCard } from '../../components/wellness/DailyConditionCard';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

export function MemberHomePage() {
  const [data, setData] = useState<TodayChecklist | null>(null);
  const [evals, setEvals] = useState<PeriodicEvaluation[]>([]);
  const [err, setErr] = useState<string | null>(null);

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
    </div>
  );
}
