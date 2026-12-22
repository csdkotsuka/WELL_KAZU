import { ArrowLeft, Download, Printer } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ReceiptData } from '../../../shared/types';
import { ReceiptDocument } from '../../components/ReceiptDocument';
import { Btn, ErrorBanner, LoadingCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { downloadReceiptPdf } from '../../lib/receiptPdf';

export function PrintReceiptPage() {
  const { eventId } = useParams();
  const [searchParams] = useSearchParams();
  const memberId = searchParams.get('memberId');
  const nav = useNavigate();

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    if (!eventId) return;
    const qs = memberId ? `?memberId=${encodeURIComponent(memberId)}` : '';
    api
      .get<ReceiptData>(`/receipts/${encodeURIComponent(eventId)}${qs}`)
      .then(setReceipt)
      .catch((ex) => setErr(ex instanceof ApiClientError ? ex.message : '領収書の読み込みに失敗しました'));
  }, [eventId, memberId]);

  async function onDownloadPdf() {
    if (!receipt) return;
    setDownloading(true);
    setErr(null);
    try {
      await downloadReceiptPdf(receipt);
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'PDFの作成に失敗しました');
    } finally {
      setDownloading(false);
    }
  }

  if (err) {
    return (
      <div className="mx-auto max-w-2xl space-y-4 p-6">
        <Btn variant="secondary" onClick={() => nav(-1)}>
          <ArrowLeft className="h-4 w-4" />
          戻る
        </Btn>
        <ErrorBanner message={err} />
      </div>
    );
  }
  if (!receipt) return <div className="mx-auto max-w-2xl p-6"><LoadingCard label="領収書を準備しています…" /></div>;

  return (
    <div className="mx-auto max-w-[220mm] px-3 py-5 sm:p-6 print:max-w-none print:p-0">
      {/* 操作バー（印刷時は非表示） */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white/95 p-4 shadow-sm">
        <Btn variant="secondary" onClick={() => nav(-1)}>
          <ArrowLeft className="h-4 w-4" />
          戻る
        </Btn>
        <div className="flex flex-wrap items-center gap-2">
          <Btn senior disabled={downloading} onClick={() => void onDownloadPdf()}>
            <Download className="h-5 w-5" />
            {downloading ? 'PDFを作成中…' : 'PDFをダウンロード（A4縦）'}
          </Btn>
          <Btn variant="secondary" onClick={() => window.print()}>
            <Printer className="h-4 w-4" />
            印刷する
          </Btn>
        </div>
      </div>

      <ReceiptDocument receipt={receipt} />
    </div>
  );
}
