import { ArrowLeft, Printer } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { PrescriptionDetail } from '../../../shared/types';
import { Btn, ErrorBanner, LoadingCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateJst } from '../../lib/format';

export function PrintPrescriptionPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [rx, setRx] = useState<PrescriptionDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!id) return;
    api
      .get<PrescriptionDetail>(`/prescriptions/${id}`)
      .then(setRx)
      .catch((ex) => setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました'));
  }, [id]);

  if (err) return <ErrorBanner message={err} />;
  if (!rx) return <LoadingCard />;

  return (
    <div className="mx-auto max-w-[210mm] bg-white p-6 text-slate-900">
      {/* 画面上の操作バー（印刷時は非表示） */}
      <div className="no-print mb-6 flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 p-4">
        <Btn variant="secondary" onClick={() => nav(-1)}>
          <ArrowLeft className="h-4 w-4" />
          戻る
        </Btn>
        <p className="text-sm font-bold text-slate-700">冷蔵庫や壁に貼れるA4サイズで印刷できます</p>
        <Btn onClick={() => window.print()}>
          <Printer className="h-4 w-4" />
          このシートを印刷する
        </Btn>
      </div>

      {/* A4 シート本体 */}
      <header className="mb-5 border-b-4 border-slate-900 pb-4">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <p className="text-sm font-extrabold text-slate-700">WellnessLink まいにち自主トレシート</p>
            <h1 className="text-3xl font-black text-slate-900">{rx.title}</h1>
          </div>
          <div className="text-right text-base font-bold">
            <p>
              お名前：<span className="text-xl font-black">{rx.memberName ?? '＿＿＿＿＿＿'} 様</span>
              {rx.memberCode ? `（ID: ${rx.memberCode}）` : ''}
            </p>
            <p className="text-sm text-slate-700">
              発行日：{formatDateJst(rx.createdAt)} ／ 担当：{rx.therapistName}
            </p>
          </div>
        </div>
        {rx.note && <p className="mt-2 rounded-xl bg-slate-100 px-3 py-2 text-base font-bold">{rx.note}</p>}
      </header>

      <div className="space-y-4">
        {rx.items.map((it, idx) => {
          const countParts = [
            it.reps ? `${it.reps}回` : null,
            it.holdSec ? `${it.holdSec}秒キープ` : null,
            it.sets ? `${it.sets}セット` : null,
          ]
            .filter(Boolean)
            .join(' × ');
          return (
            <article key={it.id} className="print-avoid-break rounded-2xl border-2 border-slate-900 p-4">
              <div className="flex flex-wrap items-start justify-between gap-4">
                {/* イラスト枠 */}
                <div className="flex h-28 w-28 shrink-0 items-center justify-center rounded-xl border-2 border-dashed border-slate-400 bg-slate-50 text-center text-xs font-bold text-slate-600">
                  {it.exercise.illustrationUrl ? (
                    <img src={it.exercise.illustrationUrl} alt={it.exercise.name} className="h-full w-full rounded-xl object-contain" />
                  ) : (
                    <span>イラスト枠<br />（手描きメモ可）</span>
                  )}
                </div>

                {/* 体操の説明（大きな文字） */}
                <div className="min-w-0 flex-1 space-y-1.5">
                  <h2 className="text-2xl font-black text-slate-900">
                    {idx + 1}. {it.exercise.name}
                    {countParts && <span className="ml-3 rounded-lg bg-slate-900 px-2.5 py-0.5 text-lg text-white">{countParts}</span>}
                  </h2>
                  <ol className="list-decimal space-y-0.5 pl-5 text-base font-bold leading-relaxed text-slate-900">
                    {it.exercise.steps.map((st, sIdx) => (
                      <li key={sIdx}>{st}</li>
                    ))}
                  </ol>
                  {(it.exercise.cautions || it.note) && (
                    <p className="rounded-lg bg-amber-50 px-2.5 py-1 text-sm font-black text-amber-950">
                      ※注意：{it.note || it.exercise.cautions}
                    </p>
                  )}
                </div>

                {/* 動画閲覧用QRコード */}
                {it.exercise.videoUrl && (
                  <div className="shrink-0 text-center">
                    <QRCodeSVG value={it.exercise.videoUrl} size={84} level="L" />
                    <p className="mt-1 text-xs font-extrabold text-slate-800">動画を見る</p>
                  </div>
                )}
              </div>
            </article>
          );
        })}
      </div>

      {/* 31日チェック欄 */}
      <section className="print-avoid-break mt-6 rounded-2xl border-2 border-slate-900 p-4">
        <h2 className="mb-2 text-lg font-black text-slate-900">できたら ○ をつけよう！（1か月カレンダー）</h2>
        <div className="grid grid-cols-10 gap-1.5 sm:grid-cols-11">
          {Array.from({ length: 31 }, (_, i) => i + 1).map((day) => (
            <div key={day} className="flex h-11 flex-col items-center justify-start rounded-lg border border-slate-700 pt-0.5">
              <span className="text-xs font-black text-slate-800">{day}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
