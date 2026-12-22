import { Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { POSTURE_METRIC_LABEL } from '../../../shared/constants';
import type { MemberPostureView, PostureReport } from '../../../shared/types';
import { ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { PersonalIntakeForm } from '../../components/wellness/PersonalIntakeForm';
import { ApiClientError, api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { formatDateJst } from '../../lib/format';

export function MemberPosturePage() {
  const { me } = useAuth();
  const [postures, setPostures] = useState<MemberPostureView[]>([]);
  const [reports, setReports] = useState<PostureReport[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!me?.hasPersonal) {
      setLoading(false);
      return;
    }
    Promise.all([
      api.get<MemberPostureView[]>('/me/postures').catch(() => [] as MemberPostureView[]),
      api.get<PostureReport[]>('/me/posture-reports').catch(() => [] as PostureReport[]),
    ])
      .then(([p, r]) => {
        setPostures(p);
        setReports(r);
      })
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

      {/* 最新の姿勢チェック結果（リアルタイム反映） */}
      <div className="space-y-3">
        <h2 className="text-xl font-black text-slate-900">姿勢分析の結果</h2>
        {postures.length === 0 ? (
          <GlassCard className="p-6 text-center">
            <p className="text-base font-black text-slate-900">まだ姿勢分析の結果はありません</p>
            <p className="mt-1 text-sm font-bold text-slate-700">
              パーソナルで写真を撮影・分析すると、ここにやさしい解説が届きます。
            </p>
          </GlassCard>
        ) : (
          postures.map((p) => {
            const imgs = (
              [
                ['正面', p.frontImageUrl],
                ['側面', p.sideImageUrl],
                ['背面', p.backImageUrl],
                ['両腕あげ・正面', p.raiseFrontImageUrl],
                ['両腕あげ・側面', p.raiseSideImageUrl],
                ['両腕あげ・背面', p.raiseBackImageUrl],
              ] as const
            ).filter(([, url]) => Boolean(url));

            const scoreEntries = p.scores
              ? (Object.entries(p.scores) as [keyof typeof POSTURE_METRIC_LABEL, number | undefined][]).filter(
                  (entry): entry is [keyof typeof POSTURE_METRIC_LABEL, number] => typeof entry[1] === 'number',
                )
              : [];

            return (
              <GlassCard key={p.id} className="space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="rounded-full bg-orange-100 px-3 py-1 text-sm font-black text-orange-950">
                    {p.phase === 'before' ? '指導前' : p.phase === 'after' ? '指導後' : '姿勢チェック'}
                  </span>
                  <span className="text-sm font-bold text-slate-700">{formatDateJst(p.createdAt)}</span>
                </div>

                {imgs.length > 0 && (
                  <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                    {imgs.map(([label, url]) => (
                      <div key={label} className="overflow-hidden rounded-2xl border border-slate-200 bg-white">
                        <p className="bg-slate-100 py-1 text-center text-xs font-black text-slate-800">{label}</p>
                        {url && <img src={url} alt={`${label}の写真`} className="h-40 w-full object-contain" />}
                      </div>
                    ))}
                  </div>
                )}

                {p.summaryMember && (
                  <div className="rounded-2xl border border-orange-200 bg-orange-50/90 p-4">
                    <p className="text-xs font-black text-orange-900">からだのポイント（参考情報）</p>
                    <p className="mt-1 whitespace-pre-wrap text-base leading-relaxed font-bold text-slate-900">
                      {p.summaryMember}
                    </p>
                  </div>
                )}

                {scoreEntries.length > 0 && (
                  <div className="space-y-2 rounded-2xl bg-white/85 p-3.5">
                    <p className="text-xs font-black text-slate-700">バランスの目安</p>
                    <div className="grid gap-2 sm:grid-cols-2">
                      {scoreEntries.map(([key, val]) => (
                        <div key={key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs font-extrabold text-slate-800">
                            <span>{POSTURE_METRIC_LABEL[key]}</span>
                            <span>{Math.round(val)}点</span>
                          </div>
                          <div className="h-2.5 overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-orange-500 to-amber-500"
                              style={{ width: `${Math.min(100, Math.max(0, val))}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </GlassCard>
            );
          })
        )}
      </div>

      {/* 指導前後の比較レポート */}
      {reports.length > 0 && (
        <div className="space-y-3">
          <h2 className="text-xl font-black text-slate-900">指導前後の比較レポート</h2>
          {reports.map((r) => (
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
          ))}
        </div>
      )}
    </div>
  );
}
