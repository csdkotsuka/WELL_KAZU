import { ArrowLeft, Camera, Sparkles, SplitSquareHorizontal } from 'lucide-react';
import { useCallback, useEffect, useState, type ChangeEvent } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import type { PoseGuideMode } from '../../../shared/constants';
import type { PostureAssessment } from '../../../shared/types';
import { LiveCameraCapture } from '../../components/posture/LiveCameraCapture';
import { Btn, ErrorBanner, GlassCard, PageHeader, RiskTagBadge } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';
import { resizeImageToJpeg } from '../../lib/image';

export function PostureCapturePage() {
  const { id: memberId } = useParams();
  const [search] = useSearchParams();
  const eventId = search.get('eventId');
  const nav = useNavigate();

  const [phase, setPhase] = useState<'before' | 'after' | 'single'>('before');
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [sideFile, setSideFile] = useState<File | null>(null);
  const [cameraTarget, setCameraTarget] = useState<'front' | 'side' | null>(null);
  const [history, setHistory] = useState<PostureAssessment[]>([]);
  const [beforeId, setBeforeId] = useState('');
  const [afterId, setAfterId] = useState('');

  const [err, setErr] = useState<string | null>(null);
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

  async function onUploadAndAnalyze() {
    if (!memberId || (!frontFile && !sideFile)) return;
    setErr(null);
    setBusy(true);
    try {
      let frontImageKey: string | null = null;
      let sideImageKey: string | null = null;
      if (frontFile) {
        const blob = await resizeImageToJpeg(frontFile);
        const up = await api.upload(blob, memberId, 'posture');
        frontImageKey = up.key;
      }
      if (sideFile) {
        const blob = await resizeImageToJpeg(sideFile);
        const up = await api.upload(blob, memberId, 'posture');
        sideImageKey = up.key;
      }
      const created = await api.post<PostureAssessment>(`/members/${memberId}/postures`, {
        eventId,
        phase,
        frontImageKey,
        sideImageKey,
      });
      await api.post(`/postures/${created.id}/analyze`);
      setFrontFile(null);
      setSideFile(null);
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

  function handleFile(setter: (f: File | null) => void) {
    return (e: ChangeEvent<HTMLInputElement>) => setter(e.target.files?.[0] ?? null);
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="姿勢撮影・AI分析（Alignment）"
        subtitle="指導前（Before）と指導後（After）の写真を登録して比較"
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
              className={`min-h-11 rounded-2xl px-4 py-2 text-sm font-extrabold ${
                phase === k ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
              }`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-slate-400 bg-white/80 p-4 text-center">
            <div>
              <Camera className="mx-auto h-8 w-8 text-slate-700" />
              <p className="mt-2 text-sm font-black text-slate-900">正面写真</p>
              <p className="mt-1 text-xs font-bold text-slate-600">{frontFile ? frontFile.name : '未選択'}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Btn type="button" onClick={() => setCameraTarget('front')}>
                ガイド付きカメラ
              </Btn>
              <label className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-extrabold text-slate-900 hover:bg-slate-50">
                画像を選択
                <input type="file" accept="image/*" onChange={handleFile(setFrontFile)} className="sr-only" />
              </label>
            </div>
          </div>

          <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border-2 border-dashed border-slate-400 bg-white/80 p-4 text-center">
            <div>
              <Camera className="mx-auto h-8 w-8 text-slate-700" />
              <p className="mt-2 text-sm font-black text-slate-900">側面写真</p>
              <p className="mt-1 text-xs font-bold text-slate-600">{sideFile ? sideFile.name : '未選択'}</p>
            </div>
            <div className="flex flex-wrap justify-center gap-2">
              <Btn type="button" onClick={() => setCameraTarget('side')}>
                ガイド付きカメラ
              </Btn>
              <label className="inline-flex min-h-12 cursor-pointer items-center justify-center rounded-2xl border border-slate-300 bg-white px-4 py-2 text-sm font-extrabold text-slate-900 hover:bg-slate-50">
                画像を選択
                <input type="file" accept="image/*" onChange={handleFile(setSideFile)} className="sr-only" />
              </label>
            </div>
          </div>
        </div>

        <Btn disabled={busy || (!frontFile && !sideFile)} onClick={() => void onUploadAndAnalyze()}>
          <Sparkles className="h-4 w-4" />
          {busy ? 'アップロード・AI分析中…' : '登録してAI姿勢分析を実行'}
        </Btn>
      </GlassCard>

      <LiveCameraCapture
        open={cameraTarget !== null}
        initialMode={(cameraTarget === 'side' ? 'side' : 'front') as PoseGuideMode}
        onClose={() => setCameraTarget(null)}
        onCapture={(file, mode) => {
          if (cameraTarget === 'side' || mode === 'side') {
            setSideFile(file);
          } else {
            setFrontFile(file);
          }
        }}
      />

      {history.length >= 2 && (
        <GlassCard className="space-y-3">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <SplitSquareHorizontal className="h-5 w-5 text-sky-700" />
            Before / After 即時比較レポート生成
          </h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="sel-before" className="mb-1 block text-xs font-extrabold text-slate-700">
                Before（指導前）
              </label>
              <select
                id="sel-before"
                value={beforeId}
                onChange={(e) => setBeforeId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold"
              >
                <option value="">選択…</option>
                {history.map((h) => (
                  <option key={h.id} value={h.id}>
                    [{h.phase}] {formatDateTimeJst(h.createdAt)}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="sel-after" className="mb-1 block text-xs font-extrabold text-slate-700">
                After（指導後）
              </label>
              <select
                id="sel-after"
                value={afterId}
                onChange={(e) => setAfterId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm font-bold"
              >
                <option value="">選択…</option>
                {history.map((h) => (
                  <option key={h.id} value={h.id}>
                    [{h.phase}] {formatDateTimeJst(h.createdAt)}
                  </option>
                ))}
              </select>
            </div>
          </div>
          <Btn disabled={busy || !beforeId || !afterId || beforeId === afterId} onClick={() => void onCompare()}>
            Before / After 比較レポートを作成する
          </Btn>
        </GlassCard>
      )}

      {history.length > 0 && (
        <GlassCard className="space-y-3">
          <h2 className="text-lg font-black text-slate-900">撮影・分析履歴</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            {history.map((h) => (
              <div key={h.id} className="rounded-2xl border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="rounded-full bg-slate-900 px-2.5 py-0.5 text-xs font-extrabold text-white">{h.phase}</span>
                  <span className="text-xs font-bold text-slate-600">{formatDateTimeJst(h.createdAt)}</span>
                </div>
                <div className="grid grid-cols-2 gap-2">
                  {h.frontImageUrl && (
                    <img src={h.frontImageUrl} alt="正面姿勢" className="h-36 w-full rounded-xl object-cover" />
                  )}
                  {h.sideImageUrl && (
                    <img src={h.sideImageUrl} alt="側面姿勢" className="h-36 w-full rounded-xl object-cover" />
                  )}
                </div>
                {h.analysis && (
                  <div className="space-y-1 text-xs font-bold text-slate-800">
                    <ul className="list-disc pl-4">
                      {h.analysis.findings.map((f, i) => (
                        <li key={i}>{f}</li>
                      ))}
                    </ul>
                    <div className="flex flex-wrap gap-1 pt-1">
                      {h.analysis.riskTags.map((t) => (
                        <RiskTagBadge key={t.code} code={t.code} size="sm" />
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        </GlassCard>
      )}
    </div>
  );
}
