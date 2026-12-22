import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import type { PostureReport } from '../../../shared/types';
import { ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { PersonalIntakeForm } from '../../components/wellness/PersonalIntakeForm';
import { ApiClientError, api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { formatDateJst } from '../../lib/format';

export function MemberPosturePage() {
  const { me } = useAuth();
  const [reports, setReports] = useState<PostureReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!me?.hasPersonal) {
      setLoading(false);
      return;
    }
    api
      .get<PostureReport[]>('/me/posture-reports')
      .then(setReports)
      .catch((ex) => setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました'))
      .finally(() => setLoading(false));
  }, [me?.hasPersonal]);

  if (loading) return <LoadingCard />;

  if (!me?.hasPersonal) {
    return (
      <div className="space-y-4">
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <Sparkles className="h-6 w-6 text-orange-700" />
          パーソナル
        </h1>
        <GlassCard className="p-8 text-center">
          <p className="text-lg font-black text-slate-900">
            このページはパーソナルトレーニングをご利用の方専用です。
          </p>
        </GlassCard>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
        <Sparkles className="h-6 w-6 text-orange-700" />
        パーソナル
      </h1>

      <ErrorBanner message={err} />

      {/* パーソナル初回問診票 */}
      <PersonalIntakeForm />

      {/* 姿勢分析レポート */}
      <div className="space-y-3">
        <h2 className="text-xl font-black text-slate-900">姿勢分析レポート</h2>
        {reports.length === 0 ? (
          <GlassCard className="p-6 text-center">
            <p className="text-base font-black text-slate-900">まだ共有された姿勢レポートはありません</p>
            <p className="mt-1 text-sm font-bold text-slate-700">
              レッスン前後に写真を撮ると、変化のレポートが届きます。
            </p>
          </GlassCard>
        ) : (
          reports.map((r) => (
            <GlassCard key={r.id} className="space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-lg font-black text-slate-900">{r.eventTitle ?? '姿勢チェック'}</h3>
                <span className="text-sm font-bold text-slate-700">{formatDateJst(r.createdAt)}</span>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                  <p className="bg-slate-100 py-1 text-center text-xs font-black text-slate-800">指導前（Before）</p>
                  {(r.before.sideImageUrl || r.before.frontImageUrl) && (
                    <img
                      src={r.before.sideImageUrl || r.before.frontImageUrl || ''}
                      alt="指導前の姿勢"
                      className="h-52 w-full object-contain"
                    />
                  )}
                </div>
                <div className="overflow-hidden rounded-2xl border border-emerald-400 bg-white">
                  <p className="bg-emerald-100 py-1 text-center text-xs font-black text-emerald-950">指導後（After）</p>
                  {(r.after.sideImageUrl || r.after.frontImageUrl) && (
                    <img
                      src={r.after.sideImageUrl || r.after.frontImageUrl || ''}
                      alt="指導後の姿勢"
                      className="h-52 w-full object-contain"
                    />
                  )}
                </div>
              </div>

              <div className="rounded-2xl bg-orange-50 p-4">
                <p className="text-xs font-black text-orange-900">先生からのコメント</p>
                <p className="mt-1 text-base leading-relaxed font-bold text-slate-900">{r.commentMember}</p>
              </div>
            </GlassCard>
          ))
        )}
      </div>
    </div>
  );
}
