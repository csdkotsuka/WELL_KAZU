import { ArrowLeft, ExternalLink } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { ReceiptData } from '../../../shared/types';
import { Btn, ErrorBanner, LoadingCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { generateReceiptPdfBlob, renderReceiptToJpegBlob } from '../../lib/receiptPdf';

export function PrintReceiptPage() {
  const { eventId } = useParams();
  const [searchParams] = useSearchParams();
  const memberId = searchParams.get('memberId');
  const nav = useNavigate();

  const [receipt, setReceipt] = useState<ReceiptData | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!eventId) return;
    let active = true;
    let createdPreview: string | null = null;
    let createdPdf: string | null = null;

    const qs = memberId ? `?memberId=${encodeURIComponent(memberId)}` : '';
    api
      .get<ReceiptData>(`/receipts/${encodeURIComponent(eventId)}${qs}`)
      .then(async (data) => {
        if (!active) return;
        setReceipt(data);
        const [jpegBlob, pdfBlob] = await Promise.all([
          renderReceiptToJpegBlob(data),
          generateReceiptPdfBlob(data),
        ]);
        if (!active) return;
        createdPreview = URL.createObjectURL(jpegBlob);
        createdPdf = URL.createObjectURL(pdfBlob);
        setPreviewUrl(createdPreview);
        setPdfUrl(createdPdf);
      })
      .catch((ex) => {
        if (!active) return;
        setErr(ex instanceof ApiClientError ? ex.message : '領収書の読み込みに失敗しました');
      });

    return () => {
      active = false;
      if (createdPreview) URL.revokeObjectURL(createdPreview);
      if (createdPdf) URL.revokeObjectURL(createdPdf);
    };
  }, [eventId, memberId]);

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

  if (!receipt || !previewUrl) {
    return (
      <div className="mx-auto max-w-2xl p-6">
        <LoadingCard label="領収書PDFを準備しています…" />
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[220mm] space-y-4 px-3 py-5 sm:p-6">
      <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white/95 p-4 shadow-sm">
        <Btn variant="secondary" onClick={() => nav(-1)}>
          <ArrowLeft className="h-4 w-4" />
          戻る
        </Btn>
        {pdfUrl && (
          <a
            href={pdfUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-slate-900 px-5 py-2.5 text-sm font-extrabold text-white shadow-sm transition hover:bg-slate-800"
          >
            <ExternalLink className="h-4 w-4" />
            PDFを開く
          </a>
        )}
      </div>

      {/* スマホでも絶対に崩れない A4 縦 PDF イメージ表示 */}
      <div className="flex justify-center">
        <img
          src={previewUrl}
          alt={`領収書 ${receipt.receiptNumber ?? ''}`}
          className="h-auto w-full max-w-[210mm] rounded-2xl border border-slate-200 bg-white shadow-lg"
        />
      </div>
    </div>
  );
}
