import { ArrowLeft, Camera, Sparkles, SplitSquareHorizontal } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { POSE_GUIDE_META, POSE_GUIDE_MODES, type PoseGuideMode } from '../../../shared/constants';
import type { PostureAssessment } from '../../../shared/types';
import { LiveCameraCapture } from '../../components/posture/LiveCameraCapture';
import { Btn, ErrorBanner, GlassCard, PageHeader, RiskTagBadge } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';
import { resizeImageToJpeg } from '../../lib/image';

type FileMap = Partial<Record<PoseGuideMode, File>>;

export function PostureCapturePage() {
  const { id: memberId } = useParams();
  const [search] = useSearchParams();
  const eventId = search.get('eventId');
  const nav = useNavigate();

  const [phase, setPhase] = useState<'before' | 'after' | 'single'>('before');
  const [files, setFiles] = useState<FileMap>({});
  const [cameraTarget, setCameraTarget] = useState<PoseGuideMode | null>(null);
  const [history, setHistory] = useState<PostureAssessment[]>([]);
  const [beforeId, setBeforeId] = useState('');
  const [afterId, setAfterId] = useState('');

  const [err, setErr] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadHistory = useCallback(async () => {
    if (!memberId) return;
    const list = await api.get<PostureAssessment[]>(`/members/${memberId}/postures`);
    setHistory(list);
    const b = list.find((p) => p.phase === 'before');
    const a = list.find((p) => p.phase === 'after');
    if (b) setBeforeId(b.id);
    if (a) setAfterId(a.id);
  }, [memberId]);

  useEffect(() => {
    void loadHistory();
  }, [loadHistory]);

  const selectedCount = POSE_GUIDE_MODES.filter((m) => Boolean(files[m])).length;

  async function uploadOne(mode: PoseGuideMode): Promise<string | null> {
    const file = files[mode];
    if (!file || !memberId) return null;
    const blob = await resizeImageToJpeg(file, 960);
    const up = await api.upload(blob, memberId, 'posture');
    return up.key;
  }

  async function onUploadAndAnalyze() {
    if (!memberId || selectedCount === 0) return;
    setErr(null);
    setStatusMsg(null);
    setBusy(true);
    try {
      const [
        frontImageKey,
        sideImageKey,
        backImageKey,
        raiseFrontImageKey,
        raiseSideImageKey,
        raiseBackImageKey,
      ] = await Promise.all([
        uploadOne('front'),
        uploadOne('side'),
        uploadOne('back'),
        uploadOne('raise_front'),
        uploadOne('raise_side'),
        uploadOne('raise_back'),
      ]);

      const created = await api.post<PostureAssessment>(`/members/${memberId}/postures`, {
        eventId,
        phase,
        frontImageKey,
        sideImageKey,
        backImageKey,
        raiseFrontImageKey,
        raiseSideImageKey,
        raiseBackImageKey,
      });
      await api.post(`/postures/${created.id}/analyze`);
      setFiles({});
      setStatusMsg('写真を保存し、AI姿勢分析を完了しました！下の履歴で確認できます。');
      await loadHistory();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '登録・分析に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onCompare() {
    if (!beforeId || !afterId) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await api.post<{ report: { id: string } }>('/posture-reports', { beforeId, afterId });
      nav(`/t/posture-reports/${res.report.id}`);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '比較レポート作成に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  function handleFile(mode: PoseGuideMode) {
    return (e: ChangeEvent<HTMLInputElement>) => {
      const f = e.target.files?.[0];
      if (!f) return;
      setFiles((prev) => ({ ...prev, [mode]: f }));
    };
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="姿勢撮影・AI分析"
        subtitle="6方向（正面・側面・背面・両上肢挙上3方向）の写真と問診内容をもとに分析"
        backTo={
          <Link to={`/t/members/${memberId}`} className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-700">
            <ArrowLeft className="h-4 w-4" />
            顧客詳細へ戻る
          </Link>
        }
      />

      <ErrorBanner message={err} />

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['before', '指導前（Before）'],
              ['after', '指導後（After）'],
              ['single', '通常評価'],
            ] as const
          ).map(([k, label]) => (
            <button
              key={k}
              type="button"
              onClick={() => setPhase(k)}
              className={`min-h-11 rounded-2xl px-4 py-2 text-sm font-extrabold transition ${
                phase === k
                  ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
                  : 'bg-white text-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {POSE_GUIDE_MODES.map((mode) => {
            const meta = POSE_GUIDE_META[mode];
            const f = files[mode];
            return (
              <div
                key={mode}
                className={`flex flex-col items-center justify-between gap-3 rounded-2xl border-2 border-dashed p-4 text-center ${
                  f ? 'border-emerald-500 bg-emerald-50/40' : 'border-slate-300 bg-white/80'
                }`}
              >
                <div>
                  <Camera className={`mx-auto h-7 w-7 ${f ? 'text-emerald-700' : 'text-slate-700'}`} />
                  <p className="mt-1.5 text-sm font-black text-slate-900">{meta.label}</p>
                  <p className="mt-0.5 text-xs font-bold text-slate-600">{f ? f.name : '未選択'}</p>
                </div>
                <div className="flex flex-wrap justify-center gap-2">
                  <Btn type="button" onClick={() => setCameraTarget(mode)}>
                    カメラ撮影
                  </Btn>
                  <label className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-extrabold text-slate-900 hover:bg-slate-50">
                    画像選択
                    <input type="file" accept="image/*" onChange={handleFile(mode)} className="sr-only" />
                  </label>
                </div>
              </div>
            );
          })}
        </div>

        <ErrorBanner message={err} />

        {statusMsg && (
          <p
            role="status"
            aria-live="polite"
            className="rounded-2xl border border-emerald-400 bg-emerald-50 px-4 py-3 text-center text-sm font-black text-emerald-950"
          >
            {statusMsg}
          </p>
        )}

        <Btn
          disabled={busy || selectedCount === 0}
          onClick={() => void onUploadAndAnalyze()}
          className="w-full"
        >
          <Sparkles className="h-4 w-4" />
          {busy ? 'アップロード・AI分析中…' : `写真を登録して AI 姿勢分析（参考情報）を実行（${selectedCount}/6枚）`}
        </Btn>
      </GlassCard>

      {/* Before/After 比較レポート作成 */}
      {history.length >= 2 && (
        <GlassCard className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <SplitSquareHorizontal className="h-5 w-5 text-orange-700" />
            指導前後の比較レポート作成
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="cmp-before" className="mb-1 block text-xs font-extrabold text-slate-700">
                指導前（Before）
              </label>
              <select
                id="cmp-before"
                value={beforeId}
                onChange={(e) => setBeforeId(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              >
                {history.map((h) => (
                  <option key={h.id} value={h.id}>
                    {formatDateTimeJst(h.createdAt)}（{h.phase}）
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="cmp-after" className="mb-1 block text-xs font-extrabold text-slate-700">
                指導後（After）
              </label>
              <select
                id="cmp-after"
                value={afterId}
                onChange={(e) => setAfterId(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold text-slate-900"
              >
                {history.map((h) => (
                  <option key={h.id} value={h.id}>
                    {formatDateTimeJst(h.createdAt)}（{h.phase}）
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Btn variant="secondary" disabled={busy || !beforeId || !afterId || beforeId === afterId} onClick={() => void onCompare()}>
            比較レポートを生成する
          </Btn>
        </GlassCard>
      )}

      {/* 過去の姿勢評価一覧 */}
      <div className="space-y-3">
        <h2 className="text-lg font-black text-slate-900">姿勢評価の履歴</h2>
        {history.map((h) => (
          <GlassCard key={h.id} className="space-y-3">
            <div className="flex items-center justify-between">
              <span className="rounded-full bg-orange-100 px-3 py-1 text-xs font-extrabold text-orange-950">
                {h.phase === 'before' ? '指導前（Before）' : h.phase === 'after' ? '指導後（After）' : '通常評価'}
              </span>
              <span className="text-xs font-bold text-slate-600">{formatDateTimeJst(h.createdAt)}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
              {(
                [
                  ['正面', h.frontImageUrl],
                  ['側面', h.sideImageUrl],
                  ['背面', h.backImageUrl],
                  ['両上肢挙上・正面', h.raiseFrontImageUrl],
                  ['両上肢挙上・側面', h.raiseSideImageUrl],
                  ['両上肢挙上・背面', h.raiseBackImageUrl],
                ] as const
              )
                .filter(([, url]) => Boolean(url))
                .map(([label, url]) => (
                  <div key={label} className="overflow-hidden rounded-xl border border-slate-200 bg-white">
                    <p className="bg-slate-100 py-0.5 text-center text-[11px] font-extrabold text-slate-700">{label}</p>
                    {url && <img src={url} alt={`${label}写真`} className="h-36 w-full object-contain" />}
                  </div>
                ))}
            </div>

            {h.analysis && (
              <div className="space-y-3 rounded-2xl bg-slate-50 p-4">
                <p className="text-xs font-black text-slate-700">AI所見（参考情報・最終判断はPTが行ってください）</p>

                {h.analysis.ptDetail && (
                  <div className="rounded-xl border border-slate-200 bg-white p-3">
                    <p className="text-xs font-black text-orange-900">PT向け詳細考察（衣服下の可能性・運動連鎖を含む）</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed font-bold text-slate-900">
                      {h.analysis.ptDetail}
                    </p>
                  </div>
                )}

                <div>
                  <p className="text-xs font-black text-slate-700">主な観察所見</p>
                  <ul className="mt-1 list-disc space-y-1 pl-5 text-sm font-bold text-slate-800">
                    {h.analysis.findings.map((f, idx) => (
                      <li key={idx}>{f}</li>
                    ))}
                  </ul>
                </div>

                {(h.analysis.suspectedTightMuscles?.length || h.analysis.suspectedWeakMuscles?.length) ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {h.analysis.suspectedTightMuscles && h.analysis.suspectedTightMuscles.length > 0 && (
                      <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                        <p className="text-xs font-black text-amber-950">硬さが疑われる筋</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs font-bold text-slate-900">
                          {h.analysis.suspectedTightMuscles.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {h.analysis.suspectedWeakMuscles && h.analysis.suspectedWeakMuscles.length > 0 && (
                      <div className="rounded-xl border border-sky-200 bg-sky-50/70 p-3">
                        <p className="text-xs font-black text-sky-950">弱化・促通が望まれる筋</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs font-bold text-slate-900">
                          {h.analysis.suspectedWeakMuscles.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : null}

                {(h.analysis.recommendedChecks?.length || h.analysis.recommendedExercises?.length) ? (
                  <div className="grid gap-2.5 sm:grid-cols-2">
                    {h.analysis.recommendedChecks && h.analysis.recommendedChecks.length > 0 && (
                      <div className="rounded-xl border border-violet-200 bg-violet-50/70 p-3">
                        <p className="text-xs font-black text-violet-950">追加で確認したい理学的検査</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs font-bold text-slate-900">
                          {h.analysis.recommendedChecks.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {h.analysis.recommendedExercises && h.analysis.recommendedExercises.length > 0 && (
                      <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-3">
                        <p className="text-xs font-black text-emerald-950">推奨アプローチ・エクササイズ</p>
                        <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs font-bold text-slate-900">
                          {h.analysis.recommendedExercises.map((m, idx) => (
                            <li key={idx}>{m}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                ) : null}

                {h.analysis.summaryMember && (
                  <div className="rounded-xl border border-orange-200 bg-orange-50/80 p-3">
                    <p className="text-xs font-black text-orange-950">ご本人ページへの表示内容（平易な概要）</p>
                    <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed font-bold text-slate-900">
                      {h.analysis.summaryMember}
                    </p>
                  </div>
                )}

                {h.analysis.riskTags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 pt-1">
                    {h.analysis.riskTags.map((t) => (
                      <RiskTagBadge key={t.code} code={t.code} size="sm" />
                    ))}
                  </div>
                )}
              </div>
            )}
          </GlassCard>
        ))}
      </div>

      <LiveCameraCapture
        open={cameraTarget !== null}
        initialMode={cameraTarget ?? 'front'}
        onClose={() => setCameraTarget(null)}
        onCapture={(file, mode) => {
          setFiles((prev) => ({ ...prev, [mode]: file }));
          setCameraTarget(null);
        }}
      />
    </div>
  );
}
