import { Flame, Heart, HeartHandshake, MessageCircle, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { CHEER_STAMP_META, type CheerStamp } from '../../../shared/constants';
import type { FeedPost } from '../../../shared/types';
import { GroupChatPanel } from '../../components/community/GroupChatPanel';
import { MemberAvatar } from '../../components/community/MemberAvatar';
import { StampPickerModal } from '../../components/community/StampPickerModal';
import { ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatRelativeTimeJa } from '../../lib/format';

type CommunityTab = 'feed' | 'chat';
type FeedScope = 'all' | 'same';

export function MemberCommunityPage() {
  const [tab, setTab] = useState<CommunityTab>('feed');
  const [scope, setScope] = useState<FeedScope>('all');
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [pickerPostId, setPickerPostId] = useState<string | null>(null);
  const [stampBusy, setStampBusy] = useState(false);

  const loadFeed = useCallback(async () => {
    try {
      setErr(null);
      setPosts(await api.get<FeedPost[]>(`/feed?scope=${scope}`));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, [scope]);

  useEffect(() => {
    if (tab === 'feed') {
      void loadFeed();
    }
  }, [tab, loadFeed]);

  async function toggleStamp(post: FeedPost, stamp: CheerStamp) {
    const has = post.myCheers.includes(stamp);
    setStampBusy(true);
    try {
      if (has) {
        await api.del(`/feed/${post.id}/cheers/${stamp}`);
      } else {
        await api.post(`/feed/${post.id}/cheers`, { stamp });
      }
      await loadFeed();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '送信に失敗しました');
    } finally {
      setStampBusy(false);
    }
  }

  const activePickerPost = posts.find((p) => p.id === pickerPostId) ?? null;

  return (
    <div className="space-y-4">
      <div className="space-y-1">
        <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
          <HeartHandshake className="h-7 w-7 text-rose-700" />
          仲間とつながる
        </h1>
        <p className="text-base font-bold text-slate-700">
          みんなの頑張りを応援したり、体操の会の仲間とおしゃべりできます。
        </p>
      </div>

      {/* メインタブ切替（フィード / 体操チャット） */}
      <div role="tablist" aria-label="仲間ページの表示切替" className="grid grid-cols-2 gap-2 rounded-3xl bg-white/80 p-1.5 shadow-xs">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'feed'}
          onClick={() => setTab('feed')}
          className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl px-3 text-lg font-black transition ${
            tab === 'feed'
              ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
              : 'text-slate-800 hover:bg-white'
          }`}
        >
          <Heart className="h-5 w-5" />
          <span>みんなのフィード</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={tab === 'chat'}
          onClick={() => setTab('chat')}
          className={`flex min-h-14 items-center justify-center gap-2 rounded-2xl px-3 text-lg font-black transition ${
            tab === 'chat'
              ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
              : 'text-slate-800 hover:bg-white'
          }`}
        >
          <MessageCircle className="h-5 w-5" />
          <span>体操チャット</span>
        </button>
      </div>

      {tab === 'chat' ? (
        <GroupChatPanel />
      ) : (
        <div className="space-y-4">
          {/* 表示範囲の切替（みんな / 同じ教室） */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              aria-pressed={scope === 'all'}
              onClick={() => setScope('all')}
              className={`min-h-12 rounded-2xl border-2 px-4 text-base font-black transition ${
                scope === 'all'
                  ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                  : 'border-slate-300 bg-white/90 text-slate-900 hover:bg-white'
              }`}
            >
              みんなの頑張り
            </button>
            <button
              type="button"
              aria-pressed={scope === 'same'}
              onClick={() => setScope('same')}
              className={`inline-flex min-h-12 items-center gap-1.5 rounded-2xl border-2 px-4 text-base font-black transition ${
                scope === 'same'
                  ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                  : 'border-slate-300 bg-white/90 text-slate-900 hover:bg-white'
              }`}
            >
              <Users className="h-4 w-4" />
              同じ教室の仲間
            </button>
          </div>

          <ErrorBanner message={err} />

          {loading ? (
            <LoadingCard label="みんなの頑張りを読み込んでいます…" />
          ) : posts.length === 0 ? (
            <GlassCard className="p-8 text-center">
              <p className="text-lg font-bold text-slate-700">
                まだ投稿がありません。今日の自主トレを完了してみましょう！
              </p>
            </GlassCard>
          ) : (
            posts.map((p) => {
              const firstMyStamp = p.myCheers[0];
              const hasCheered = Boolean(firstMyStamp);
              const myEmoji = firstMyStamp ? CHEER_STAMP_META[firstMyStamp].emoji : null;

              return (
                <GlassCard key={p.id} className="space-y-3.5">
                  {/* Duolingo風ヘッダー（アバター＋名前＋相対時間） */}
                  <div className="flex items-center gap-3">
                    <MemberAvatar name={p.nickname} seed={p.memberId} />
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-lg font-black text-slate-900">
                          {p.nickname} さん{p.isMine ? '（あなた）' : ''}
                        </span>
                        {p.isSameClass && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-sm font-black text-sky-950">
                            <Users className="h-3.5 w-3.5" />
                            同じ教室
                          </span>
                        )}
                      </div>
                      <p className="text-sm font-bold text-slate-600">{formatRelativeTimeJa(p.createdAt)}</p>
                    </div>
                  </div>

                  {/* Duolingo風吹き出しコンテンツ */}
                  <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4">
                    <p className="text-lg leading-relaxed font-bold text-slate-900">{p.message}</p>
                    {p.streakDays > 1 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-950">
                        <Flame className="h-4 w-4" />
                        {p.streakDays}日連続で達成中
                      </span>
                    )}
                  </div>

                  {/* 通常時は1つの応援ボタンのみ表示（タップでスタンプ選択を開く） */}
                  <div className="space-y-2 pt-0.5">
                    <button
                      type="button"
                      onClick={() => setPickerPostId(p.id)}
                      aria-haspopup="dialog"
                      className={`inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 px-5 py-2.5 text-base font-black transition active:scale-[0.98] ${
                        hasCheered
                          ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                          : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                      }`}
                    >
                      {myEmoji ? (
                        <span className="text-xl leading-none" aria-hidden="true">
                          {myEmoji}
                        </span>
                      ) : (
                        <Heart className="h-5 w-5 text-rose-700" />
                      )}
                      <span>{hasCheered ? '応援済み' : '応援する'}</span>
                      {p.totalCheers > 0 && (
                        <span className={`ml-1 rounded-full px-2 py-0.5 text-sm font-black ${hasCheered ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-900'}`}>
                          {p.totalCheers}
                        </span>
                      )}
                    </button>

                    {p.cheerUsers.length > 0 && (
                      <p className="text-sm font-bold text-slate-700">
                        応援：{p.cheerUsers.slice(0, 2).join('・')}
                        {p.cheerUsers.length > 2 ? `・ほか${p.cheerUsers.length - 2}人` : ''}
                      </p>
                    )}
                  </div>
                </GlassCard>
              );
            })
          )}
        </div>
      )}

      {/* タップ時に開くスタンプ選択モーダル */}
      <StampPickerModal
        post={activePickerPost}
        busy={stampBusy}
        onClose={() => setPickerPostId(null)}
        onToggle={(post, stamp) => void toggleStamp(post, stamp)}
      />
    </div>
  );
}
