import { formatYen } from '../../shared/constants';
import type { ReceiptData } from '../../shared/types';
import { formatDateJst, formatTimeJst } from '../lib/format';
import { OtsukaSeal } from './OtsukaSeal';

function formatHoursLabel(minutes: number): string {
  if (minutes <= 0) return '1回';
  const hrs = minutes / 60;
  const hrsText = Number.isInteger(hrs) ? `${hrs}時間` : `${hrs.toFixed(1)}時間`;
  return `${minutes}分（${hrsText}）`;
}

export function ReceiptDocument({ receipt }: { receipt: ReceiptData }) {
  const sealChars = receipt.issuerName.replace(/\s+/g, '').slice(0, 2) || '大塚';
  const dateText = formatDateJst(receipt.eventStartAt);
  const timeRange = `${formatTimeJst(receipt.eventStartAt)}〜${formatTimeJst(receipt.eventEndAt)}`;
  const issuedDateText = formatDateJst(receipt.issuedAt);
  const quantityLabel = receipt.eventType === 'personal' ? formatHoursLabel(receipt.durationMinutes) : '1回';
  const unitPriceLabel =
    receipt.eventType === 'personal' && receipt.hourlyRate
      ? `${formatYen(receipt.hourlyRate)} / 時間`
      : formatYen(receipt.amount);

  return (
    <article
      className="mx-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-lg sm:p-12 print:max-w-none print:rounded-none print:border-0 print:p-6 print:shadow-none"
      style={{
        fontFamily: '"Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", "Hiragino Sans", serif',
        minHeight: '260mm',
      }}
    >
      {/* 上部飾り線 */}
      <div className="mb-8 border-t-4 border-slate-900 pt-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="text-xs font-bold tracking-widest text-slate-600 uppercase">
            WELL_KAZU OFFICIAL RECEIPT
          </div>
          <div className="text-right text-sm font-bold text-slate-700">
            <p>領収書番号：{receipt.receiptNumber ?? '発行待ち'}</p>
            <p className="mt-0.5">発行日：{issuedDateText}</p>
          </div>
        </div>

        <h1 className="mt-6 text-center text-3xl font-black tracking-[0.45em] text-slate-900 sm:text-4xl">
          領収書
        </h1>
        <div className="mx-auto mt-2 h-0.5 w-36 bg-slate-900" />
      </div>

      {/* 宛名 */}
      <div className="mt-8 space-y-2">
        <div className="inline-flex min-w-[240px] max-w-full items-baseline justify-between gap-4 border-b-2 border-slate-900 pb-2">
          <span className="text-2xl font-black text-slate-900">{receipt.recipientName}</span>
          <span className="text-xl font-bold text-slate-900">様</span>
        </div>
        <p className="pt-2 text-base font-bold text-slate-800">下記正に領収いたしました。</p>
      </div>

      {/* 領収金額ボックス */}
      <div className="mt-8 rounded-xl border-2 border-slate-900 bg-slate-50/90 px-6 py-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3">
          <span className="text-base font-black tracking-widest text-slate-700">金額（税込）</span>
          <span className="text-3xl font-black tracking-wider text-slate-900 sm:text-4xl">
            {formatYen(receipt.amount)} -
          </span>
        </div>
      </div>

      {/* 但し書き */}
      <div className="mt-6 border-b border-slate-400 pb-3 text-base font-bold text-slate-900">
        <span className="mr-4 font-black text-slate-700">但</span>
        <span>{receipt.description}</span>
      </div>

      {/* 明細テーブル */}
      <div className="mt-8">
        <h2 className="mb-2 text-sm font-black tracking-wider text-slate-700">ご利用明細</h2>
        <div className="overflow-x-auto">
          <table className="w-full border-collapse border border-slate-400 text-sm sm:text-base">
            <thead>
              <tr className="bg-slate-100 text-slate-900">
                <th className="border border-slate-400 px-3 py-2.5 text-left font-black">ご利用日時</th>
                <th className="border border-slate-400 px-3 py-2.5 text-left font-black">内容</th>
                <th className="border border-slate-400 px-3 py-2.5 text-center font-black">数量・時間</th>
                <th className="border border-slate-400 px-3 py-2.5 text-right font-black">単価</th>
                <th className="border border-slate-400 px-3 py-2.5 text-right font-black">金額</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="border border-slate-400 px-3 py-3 font-bold whitespace-nowrap">
                  {dateText}
                  <br />
                  <span className="text-xs text-slate-700">{timeRange}</span>
                </td>
                <td className="border border-slate-400 px-3 py-3 font-bold">
                  <p>{receipt.eventTitle}</p>
                  {receipt.venue && <p className="mt-0.5 text-xs text-slate-600">会場：{receipt.venue}</p>}
                </td>
                <td className="border border-slate-400 px-3 py-3 text-center font-bold whitespace-nowrap">
                  {quantityLabel}
                </td>
                <td className="border border-slate-400 px-3 py-3 text-right font-bold whitespace-nowrap">
                  {unitPriceLabel}
                </td>
                <td className="border border-slate-400 px-3 py-3 text-right font-black whitespace-nowrap">
                  {formatYen(receipt.amount)}
                </td>
              </tr>
              <tr className="bg-slate-50">
                <td colSpan={4} className="border border-slate-400 px-3 py-2.5 text-right font-black">
                  合計金額（税込）
                </td>
                <td className="border border-slate-400 px-3 py-2.5 text-right text-lg font-black whitespace-nowrap">
                  {formatYen(receipt.amount)}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </div>

      {/* 下部：収入印紙欄 ＆ 発行元＋大塚印鑑 */}
      <div className="mt-12 grid gap-8 border-t border-slate-300 pt-8 sm:grid-cols-2">
        {/* 左側：収入印紙枠・備考 */}
        <div className="space-y-4">
          <div className="flex h-24 w-36 flex-col items-center justify-center rounded border border-dashed border-slate-500 text-center">
            <span className="text-xs font-bold tracking-widest text-slate-600">収入印紙</span>
            <span className="mt-1 text-[10px] font-bold text-slate-500">
              {receipt.amount >= 50000 ? '貼付欄' : '※5万円未満非課税'}
            </span>
          </div>
          <p className="text-xs leading-relaxed font-bold text-slate-600">
            ※本書は電子領収書として発行されています。
            <br />
            ※内容にお心当たりがない場合は発行元までお問い合わせください。
          </p>
        </div>

        {/* 右側：発行元住所・氏名・印鑑 */}
        <div className="flex flex-col items-start justify-end sm:items-end">
          <div className="text-left text-sm leading-relaxed font-bold text-slate-900">
            <p className="text-xs font-black tracking-widest text-slate-600">WELL_KAZU</p>
            <p className="mt-1">〒{receipt.issuerPostalCode}</p>
            <p>{receipt.issuerAddress}</p>
            <div className="mt-2 flex items-center gap-3">
              <p className="text-lg font-black tracking-wider text-slate-900">{receipt.issuerName}</p>
              <OtsukaSeal name={sealChars} size={60} className="shrink-0 opacity-90" />
            </div>
          </div>
        </div>
      </div>
    </article>
  );
}
