import { Flame, HeartHandshake } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CHEER_STAMP_META, CHEER_STAMPS, type CheerStamp } from '../../../shared/constants';
import type { FeedPost } from '../../../shared/types';
import { ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';

export function MemberCommunityPage() {
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setPosts(await api.get<FeedPost[]>('/feed'));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function toggleStamp(post: FeedPost, stamp: CheerStamp) {
    const has = post.myCheers.includes(stamp);
    try {
      if (has) {
        await api.del(`/feed/${post.id}/cheers/${stamp}`);
      } else {
        await api.post(`/feed/${post.id}/cheers`, { stamp });
      }
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '送信に失敗しました');
    }
  }

  if (loading) return <LoadingCard />;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <HeartHandshake className="h-6 w-6 text-rose-700" />
          仲間のタイムライン
        </h1>
        <p className="text-sm font-bold text-slate-700">同じ教室の仲間に「拍手」や「応援」を送りましょう！</p>
      </div>

      <ErrorBanner message={err} />

      {posts.length === 0 ? (
        <GlassCard className="p-8 text-center">
          <p className="text-base font-bold text-slate-700">まだ仲間の投稿がありません。今日の自主トレを完了してみましょう！</p>
        </GlassCard>
      ) : (
        posts.map((p) => (
          <GlassCard key={p.id} className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="text-lg font-black text-slate-900">
                  {p.nickname} さん{p.isMine ? '（あなた）' : ''}
                </span>
                {p.streakDays > 1 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-black text-amber-950">
                    <Flame className="h-3.5 w-3.5" />
                    {p.streakDays}日連続
                  </span>
                )}
              </div>
              <span className="text-xs font-bold text-slate-600">{formatDateTimeJst(p.createdAt)}</span>
            </div>

            <p className="text-base font-bold text-slate-900">{p.message}</p>

            <div className="grid grid-cols-4 gap-2 pt-1">
              {CHEER_STAMPS.map((st) => {
                const meta = CHEER_STAMP_META[st];
                const active = p.myCheers.includes(st);
                const count = p.cheers[st] ?? 0;
                return (
                  <button
                    key={st}
                    type="button"
                    aria-pressed={active}
                    onClick={() => void toggleStamp(p, st)}
                    className={`flex min-h-12 flex-col items-center justify-center rounded-2xl border-2 px-2 py-1.5 transition ${
                      active
                        ? 'border-slate-900 bg-slate-900 text-white'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  >
                    <span className="text-lg" aria-hidden="true">
                      {meta.emoji}
                    </span>
                    <span className="text-xs font-black">
                      {meta.label} {count > 0 ? count : ''}
                    </span>
                  </button>
                );
              })}
            </div>
          </GlassCard>
        ))
      )}
    </div>
  );
}
