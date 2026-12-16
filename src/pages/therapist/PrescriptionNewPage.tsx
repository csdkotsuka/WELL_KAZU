import { ArrowLeft, Printer, Save, Sparkles } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { findRiskTag } from '../../../shared/constants';
import type { Exercise, PrescriptionDetail, PrescriptionSuggestion } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';

export function PrescriptionNewPage() {
  const { id: memberId } = useParams();
  const nav = useNavigate();

  const [exercises, setExercises] = useState<Exercise[]>([]);
  const [title, setTitle] = useState('個別自主トレーニングメニュー');
  const [note, setNote] = useState('');
  const [rationale, setRationale] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [source, setSource] = useState<'manual' | 'ai'>('manual');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api.get<Exercise[]>('/exercises').then(setExercises).catch(() => {});
  }, []);

  async function onSuggest() {
    if (!memberId) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await api.post<PrescriptionSuggestion>(`/members/${memberId}/prescriptions/suggest`);
      setTitle(res.title);
      setRationale(res.rationale);
      setSelectedIds(res.items.map((i) => i.exerciseId));
      setSource('ai');
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'AI提案に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onSave(goPrint: boolean) {
    if (!memberId || selectedIds.length === 0) return;
    setErr(null);
    setBusy(true);
    try {
      const items = selectedIds.map((exId) => {
        const ex = exercises.find((e) => e.id === exId);
        return {
          exerciseId: exId,
          reps: ex?.defaultReps ?? null,
          sets: ex?.defaultSets ?? null,
          holdSec: ex?.defaultHoldSec ?? null,
          frequency: '毎日',
          note: null,
        };
      });
      const created = await api.post<PrescriptionDetail>(`/members/${memberId}/prescriptions`, {
        title,
        note,
        source,
        items,
      });
      nav(goPrint ? `/print/prescriptions/${created.id}` : `/t/members/${memberId}`);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="自主トレ処方"
        subtitle="評価・リスクタグに合わせて個別メニューを作成"
        backTo={
          <Link to={`/t/members/${memberId}`} className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-700">
            <ArrowLeft className="h-4 w-4" />
            顧客詳細へ戻る
          </Link>
        }
        action={
          <Btn disabled={busy} onClick={() => void onSuggest()}>
            <Sparkles className="h-4 w-4" />
            {busy ? 'AI提案中…' : 'Geminiでメニュー自動提案'}
          </Btn>
        }
      />

      <ErrorBanner message={err} />

      {rationale && (
        <GlassCard className="border-sky-300 bg-sky-50/90">
          <p className="text-xs font-black text-sky-900">AI選定理由（参考情報）</p>
          <p className="mt-1 text-sm font-bold text-slate-900">{rationale}</p>
        </GlassCard>
      )}

      <GlassCard className="space-y-4">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label htmlFor="rx-title" className="mb-1 block text-sm font-extrabold text-slate-800">
              処方名
            </label>
            <input
              id="rx-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold"
            />
          </div>
          <div>
            <label htmlFor="rx-note" className="mb-1 block text-sm font-extrabold text-slate-800">
              参加者へのひとこと
            </label>
            <input
              id="rx-note"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="無理のない範囲で続けましょう"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold"
            />
          </div>
        </div>

        <div className="grid gap-2 sm:grid-cols-2">
          {exercises.map((ex) => {
            const checked = selectedIds.includes(ex.id);
            return (
              <label
                key={ex.id}
                className={`flex min-h-14 cursor-pointer items-start gap-3 rounded-2xl border p-3 ${
                  checked ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white/60'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelectedIds((prev) => (prev.includes(ex.id) ? prev.filter((x) => x !== ex.id) : [...prev, ex.id]))
                  }
                  className="mt-1 h-5 w-5 accent-slate-900"
                />
                <div>
                  <p className="text-sm font-black text-slate-900">{ex.name}</p>
                  <p className="text-xs font-bold text-slate-600">{ex.description}</p>
                  {ex.contraindicatedTags.length > 0 && (
                    <p className="mt-0.5 text-xs font-bold text-rose-800">
                      注意: {ex.contraindicatedTags.map((t) => findRiskTag(t)?.label ?? t).join('・')}
                    </p>
                  )}
                </div>
              </label>
            );
          })}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <Btn variant="secondary" disabled={busy || selectedIds.length === 0} onClick={() => void onSave(false)}>
            <Save className="h-4 w-4" />
            承認して処方する
          </Btn>
          <Btn disabled={busy || selectedIds.length === 0} onClick={() => void onSave(true)}>
            <Printer className="h-4 w-4" />
            承認してA4印刷シートを開く
          </Btn>
        </div>
      </GlassCard>
    </div>
  );
}
