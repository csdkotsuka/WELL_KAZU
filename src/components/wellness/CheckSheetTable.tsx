import { Check, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import type { CheckSheetCatalogItem, CheckSheetEntry, MemberCheckSheetSummary } from '../../../shared/types';
import { GlassCard } from '../ui';

const DAYS = Array.from({ length: 30 }, (_, i) => i + 1);

export function CheckSheetRotateHint() {
  return (
    <p className="inline-flex items-center gap-1.5 rounded-full bg-orange-50 px-3 py-1.5 text-xs font-extrabold text-orange-900 sm:hidden">
      <Smartphone className="h-4 w-4 shrink-0 rotate-90" />
      <span>スマホを横向きにすると見やすくなります</span>
    </p>
  );
}

/**
 * 30日×全種目の共通チェックリスト表（読み取り専用）
 * 種目は DB の exercises テーブルから動的取得した catalog を単一情報源として表示する。
 */
export function CheckSheetMatrix({
  catalog,
  entries,
  highlightDay,
}: {
  catalog: readonly CheckSheetCatalogItem[];
  entries: CheckSheetEntry[];
  highlightDay?: number;
}) {
  const entryMap = new Map<number, CheckSheetEntry>();
  for (const e of entries) entryMap.set(e.dayNumber, e);

  return (
    <div className="space-y-2">
      <CheckSheetRotateHint />
      <div className="overflow-x-auto">
        <table className="w-full min-w-[760px] border-collapse text-center text-xs">
          <thead>
            <tr className="border-b border-slate-300 text-slate-700">
              <th className="py-1.5 pr-2 text-left font-black whitespace-nowrap">運動項目</th>
              {DAYS.map((d) => {
                const cdate = entryMap.get(d)?.checkedDate;
                const md =
                  cdate && cdate.length >= 10
                    ? `${Number(cdate.slice(5, 7))}/${Number(cdate.slice(8, 10))}`
                    : '';
                const isHl = highlightDay === d;
                return (
                  <th
                    key={d}
                    className={`w-8 py-1 font-extrabold leading-tight ${isHl ? 'rounded-t-lg bg-orange-100 text-orange-950' : ''}`}
                  >
                    <span className="block">{d}</span>
                    <span className="block text-[10px] font-bold text-slate-600">{md || '-'}</span>
                  </th>
                );
              })}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {catalog.map((ex) => (
              <tr key={ex.id}>
                <td className="py-1.5 pr-2 text-left font-bold text-slate-900 whitespace-nowrap">
                  {ex.num}. {ex.label}
                </td>
                {DAYS.map((d) => {
                  const done = entryMap.get(d)?.items.includes(ex.id) ?? false;
                  const isHl = highlightDay === d;
                  return (
                    <td key={d} className={`py-1.5 ${isHl ? 'bg-orange-50' : ''}`}>
                      {done ? (
                        <span
                          aria-label={`${d}日目 ${ex.label} 実施`}
                          className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white"
                        >
                          <Check className="h-3 w-3" />
                        </span>
                      ) : (
                        <span className="text-slate-300">・</span>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/**
 * 管理者向けの個人別チェックリスト一覧（メンバーごとに統一カードで表示）
 */
export function CheckSheetSummaryList({
  catalog,
  summaries,
  emptyText = 'チェックリストの記録はまだありません。',
}: {
  catalog: readonly CheckSheetCatalogItem[];
  summaries: MemberCheckSheetSummary[];
  emptyText?: string;
}) {
  if (summaries.length === 0) {
    return (
      <GlassCard className="p-6 text-center">
        <p className="text-sm font-bold text-slate-600">{emptyText}</p>
      </GlassCard>
    );
  }

  return (
    <div className="space-y-3">
      {summaries.map((s) => (
        <GlassCard key={s.memberId} className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <Link
                to={`/t/members/${s.memberId}`}
                className="text-lg font-black text-slate-900 underline decoration-slate-400"
              >
                {s.memberName}
              </Link>
              {s.memberCode && <span className="ml-2 text-xs font-extrabold text-slate-600">{s.memberCode}</span>}
              {s.goalText && <p className="text-xs font-bold text-slate-700">目標: {s.goalText}</p>}
            </div>
            <div className="flex items-center gap-2 text-xs font-black">
              <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-950">
                2種目以上: {s.qualifiedDays} / 30日
              </span>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
                記録日数: {s.completedDays}日
              </span>
            </div>
          </div>

          <CheckSheetMatrix catalog={catalog} entries={s.entries} />
        </GlassCard>
      ))}
    </div>
  );
}
