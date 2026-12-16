import { Plus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { findRiskTag } from '../../../shared/constants';
import type { Exercise } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';

export function ExercisesPage() {
  const [list, setList] = useState<Exercise[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [cautions, setCautions] = useState('');
  const [stepsText, setStepsText] = useState('');
  const [err, setErr] = useState<string | null>(null);

  async function load() {
    setLoading(true);
    try {
      setList(await api.get<Exercise[]>('/exercises'));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    try {
      await api.post('/exercises', {
        name,
        description,
        cautions,
        steps: stepsText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
        videoUrl: null,
        posture: 'sitting',
        contraindicatedTags: [],
        alternativeExerciseId: null,
        defaultReps: 10,
        defaultSets: 2,
        defaultHoldSec: null,
      });
      setShowForm(false);
      setName('');
      setDescription('');
      setCautions('');
      setStepsText('');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '登録に失敗しました');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="エクササイズライブラリ"
        subtitle="自主トレ処方・一括配信で使う体操種目"
        action={
          <Btn onClick={() => setShowForm((v) => !v)}>
            <Plus className="h-4 w-4" />
            {showForm ? '閉じる' : '種目を追加'}
          </Btn>
        }
      />
      <ErrorBanner message={err} />

      {showForm && (
        <GlassCard>
          <form onSubmit={(e) => void onCreate(e)} className="space-y-3">
            <input
              required
              placeholder="体操名（例: タオルつぶし）"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold"
            />
            <input
              placeholder="概要"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold"
            />
            <textarea
              rows={3}
              placeholder="手順（1行に1ステップ）"
              value={stepsText}
              onChange={(e) => setStepsText(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold"
            />
            <input
              placeholder="注意点"
              value={cautions}
              onChange={(e) => setCautions(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-sm font-bold"
            />
            <Btn type="submit">登録する</Btn>
          </form>
        </GlassCard>
      )}

      {loading ? (
        <LoadingCard />
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {list.map((ex) => (
            <GlassCard key={ex.id} className="space-y-1.5">
              <div className="flex items-center justify-between">
                <h2 className="text-lg font-black text-slate-900">{ex.name}</h2>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-700">
                  {ex.posture === 'sitting' ? '座位' : ex.posture === 'standing' ? '立位' : '臥位'}
                </span>
              </div>
              <p className="text-sm font-bold text-slate-700">{ex.description}</p>
              {ex.cautions && <p className="text-xs font-bold text-amber-900">注意: {ex.cautions}</p>}
              {ex.contraindicatedTags.length > 0 && (
                <p className="text-xs font-extrabold text-rose-800">
                  禁忌タグ: {ex.contraindicatedTags.map((t) => findRiskTag(t)?.label ?? t).join('・')}
                </p>
              )}
            </GlassCard>
          ))}
        </div>
      )}
    </div>
  );
}
