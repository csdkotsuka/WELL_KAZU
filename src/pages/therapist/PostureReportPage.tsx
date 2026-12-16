import { ArrowLeft, CheckCircle2, Eye, Share2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { POSTURE_METRIC_LABEL, type PostureMetric } from '../../../shared/constants';
import type { PostureReport } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

function PostureImageWithGuide({ src, label, showGuide }: { src: string | null; label: string; showGuide: boolean }) {
  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
      <span className="absolute top-2 left-2 z-10 rounded-full bg-slate-900/85 px-3 py-1 text-xs font-black text-white">
        {label}
      </span>
      {src ? (
        <img src={src} alt={label} className="h-72 w-full object-contain bg-slate-900/5" />
      ) : (
        <div className="flex h-72 items-center justify-center text-sm font-bold text-slate-500">画像なし</div>
      )}
      {showGuide && src && (
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
          {/* 中央垂直線（重心線） */}
          <line x1="50" y1="0" x2="50" y2="100" stroke="#0284c7" strokeWidth="0.6" strokeDasharray="2 2" />
          {/* 肩・骨盤の水平線 */}
          <line x1="10" y1="28" x2="90" y2="28" stroke="#10b981" strokeWidth="0.5" strokeDasharray="2 2" />
          <line x1="10" y1="54" x2="90" y2="54" stroke="#10b981" strokeWidth="0.5" strokeDasharray="2 2" />
        </svg>
      )}
    </div>
  );
}

export function PostureReportPage() {
  const { id } = useParams();
  const [report, setReport] = useState<PostureReport | null>(null);
  const [showGuide, setShowGuide] = useState(true);
  const [viewAngle, setViewAngle] = useState<'front' | 'side'>('side');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    if (!id) return;
    try {
      setReport(await api.get<PostureReport>(`/posture-reports/${id}`));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    }
  }, [id]);

  useEffect(() => {
    void load();
  }, [load]);

  async function share() {
    if (!id) return;
    setBusy(true);
    try {
      await api.post(`/posture-reports/${id}/share`);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '共有に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  if (err) return <ErrorBanner message={err} />;
  if (!report) return <LoadingCard />;

  const beforeImg = viewAngle === 'front' ? report.before.frontImageUrl : report.before.sideImageUrl;
  const afterImg = viewAngle === 'front' ? report.after.frontImageUrl : report.after.sideImageUrl;

  return (
    <div className="space-y-5">
      <PageHeader
        title={`Before / After 姿勢比較（${report.memberName} 様）`}
        subtitle={formatDateTimeJst(report.createdAt)}
        backTo={
          <Link to={`/t/members/${report.memberId}`} className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-700">
            <ArrowLeft className="h-4 w-4" />
            顧客詳細へ
          </Link>
        }
        action={
          report.sharedAt ? (
            <span className="inline-flex items-center gap-1.5 rounded-2xl bg-emerald-100 px-4 py-2.5 text-sm font-black text-emerald-950">
              <CheckCircle2 className="h-4 w-4" />
              参加者へ共有済み
            </span>
          ) : (
            <Btn disabled={busy} onClick={() => void share()}>
              <Share2 className="h-4 w-4" />
              参加者画面へ共有する
            </Btn>
          )
        }
      />

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-2">
            {(['side', 'front'] as const).map((a) => (
              <button
                key={a}
                type="button"
                onClick={() => setViewAngle(a)}
                className={`min-h-10 rounded-xl px-4 text-sm font-extrabold ${
                  viewAngle === a ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
                }`}
              >
                {a === 'side' ? '側面（横向き）' : '正面'}
              </button>
            ))}
          </div>
          <Btn variant="secondary" onClick={() => setShowGuide((v) => !v)}>
            <Eye className="h-4 w-4" />
            ガイドライン {showGuide ? 'ON' : 'OFF'}
          </Btn>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <PostureImageWithGuide src={beforeImg} label="指導前（Before）" showGuide={showGuide} />
          <PostureImageWithGuide src={afterImg} label="指導後（After）" showGuide={showGuide} />
        </div>
      </GlassCard>

      <div className="grid gap-4 md:grid-cols-2">
        <GlassCard className="space-y-2">
          <h2 className="text-lg font-black text-slate-900">参加者向け解説コメント</h2>
          <p className="text-base font-bold leading-relaxed text-slate-800">{report.commentMember}</p>
        </GlassCard>
        <GlassCard className="space-y-2">
          <h2 className="text-lg font-black text-slate-900">セラピスト向け専門所見</h2>
          <p className="text-sm font-bold leading-relaxed text-slate-800">{report.commentTherapist}</p>
        </GlassCard>
      </div>

      <GlassCard className="space-y-2">
        <h2 className="text-lg font-black text-slate-900">指標の変化（マイナスは改善）</h2>
        <div className="grid gap-2 sm:grid-cols-5">
          {(Object.keys(POSTURE_METRIC_LABEL) as PostureMetric[]).map((k) => {
            const diff = report.metricsDiff[k] ?? 0;
            return (
              <div key={k} className="rounded-2xl bg-white p-3 text-center">
                <p className="text-xs font-extrabold text-slate-700">{POSTURE_METRIC_LABEL[k]}</p>
                <p className={`mt-1 text-xl font-black ${diff < 0 ? 'text-emerald-700' : 'text-slate-900'}`}>
                  {diff > 0 ? `+${diff}` : diff}
                </p>
              </div>
            );
          })}
        </div>
      </GlassCard>
    </div>
  );
}
