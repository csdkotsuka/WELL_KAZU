import { Flame, Heart, HeartHandshake, MessageCircle, Send, Smile, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { CHAT_EMOJI_OPTIONS, CHEER_STAMP_META, type CheerStamp } from '../../../shared/constants';
import type { FeedComment, FeedPost } from '../../../shared/types';
import { GroupChatPanel } from '../../components/community/GroupChatPanel';
import { MemberAvatar } from '../../components/community/MemberAvatar';
import { StampPickerModal } from '../../components/community/StampPickerModal';
import { ErrorBanner, GlassCard, LoadingCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { formatRelativeTimeJa } from '../../lib/format';

type CommunityTab = 'feed' | 'chat';
type FeedScope = 'all' | 'same';

export function MemberCommunityPage() {
  const { refresh } = useAuth();
  const [tab, setTab] = useState<CommunityTab>('feed');
  const [scope, setScope] = useState<FeedScope>('all');
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [pickerPostId, setPickerPostId] = useState<string | null>(null);
  const [stampBusy, setStampBusy] = useState(false);

  // 応援メッセージ送信
  const [openMsgPostId, setOpenMsgPostId] = useState<string | null>(null);
  const [msgDraft, setMsgDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [msgBusy, setMsgBusy] = useState(false);

  const loadFeed = useCallback(async () => {
    try {
      setErr(null);
      setPosts(await api.get<FeedPost[]>(`/feed?scope=${scope}`));
      void refresh();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }, [scope, refresh]);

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

  async function sendComment(e: FormEvent, postId: string) {
    e.preventDefault();
    if (!msgDraft.trim() || msgBusy) return;
    setMsgBusy(true);
    setErr(null);
    try {
      const created = await api.post<FeedComment>(`/feed/${postId}/comments`, {
        message: msgDraft.trim(),
      });
      setPosts((prev) =>
        prev.map((p) => (p.id === postId ? { ...p, comments: [...p.comments, created] } : p)),
      );
      setMsgDraft('');
      setEmojiOpen(false);
      setOpenMsgPostId(null);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'メッセージの送信に失敗しました');
    } finally {
      setMsgBusy(false);
    }
  }

  async function deleteComment(postId: string, commentId: string) {
    try {
      setErr(null);
      await api.del(`/feed/${postId}/comments/${commentId}`);
      setPosts((prev) =>
        prev.map((p) =>
          p.id === postId ? { ...p, comments: p.comments.filter((cm) => cm.id !== commentId) } : p,
        ),
      );
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '削除に失敗しました');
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
              const isComposerOpen = openMsgPostId === p.id;

              return (
                <GlassCard key={p.id} className="space-y-3.5">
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

                  <div className="space-y-2 rounded-2xl border border-slate-200/80 bg-slate-50/90 p-4">
                    <p className="text-lg leading-relaxed font-bold text-slate-900">{p.message}</p>
                    {p.streakDays > 1 && (
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-100 px-3 py-1 text-sm font-black text-amber-950">
                        <Flame className="h-4 w-4" />
                        {p.streakDays}日連続で達成中
                      </span>
                    )}
                  </div>

                  {/* 応援ボタン ＋ メッセージボタン */}
                  <div className="space-y-2 pt-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setPickerPostId(p.id)}
                        aria-haspopup="dialog"
                        className={`inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 px-4 py-2 text-base font-black transition active:scale-[0.98] ${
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
                          <span
                            className={`ml-0.5 rounded-full px-2 py-0.5 text-sm font-black ${
                              hasCheered ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-900'
                            }`}
                          >
                            {p.totalCheers}
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          if (isComposerOpen) {
                            setOpenMsgPostId(null);
                            setEmojiOpen(false);
                          } else {
                            setOpenMsgPostId(p.id);
                            setMsgDraft('');
                            setEmojiOpen(false);
                          }
                        }}
                        className={`inline-flex min-h-12 items-center gap-2 rounded-2xl border-2 px-4 py-2 text-base font-black transition ${
                          isComposerOpen
                            ? 'border-orange-600 bg-orange-50 text-orange-950'
                            : 'border-slate-300 bg-white text-slate-900 hover:bg-slate-50'
                        }`}
                      >
                        <MessageCircle className="h-5 w-5 text-orange-700" />
                        <span>メッセージ</span>
                        {p.comments.length > 0 && (
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-sm font-black text-slate-900">
                            {p.comments.length}
                          </span>
                        )}
                      </button>
                    </div>

                    {p.cheerUsers.length > 0 && (
                      <p className="text-sm font-bold text-slate-700">
                        応援：{p.cheerUsers.slice(0, 2).join('・')}
                        {p.cheerUsers.length > 2 ? `・ほか${p.cheerUsers.length - 2}人` : ''}
                      </p>
                    )}

                    {/* 届いたメッセージ一覧 */}
                    {p.comments.length > 0 && (
                      <ul className="space-y-2 rounded-2xl border border-slate-200/80 bg-white/80 p-3">
                        {p.comments.map((cm) => (
                          <li key={cm.id} className="flex items-start justify-between gap-2 text-sm">
                            <div className="min-w-0 flex-1">
                              <span className="font-black text-slate-900">{cm.senderNickname} さん：</span>
                              <span className="break-words font-bold text-slate-800">{cm.message}</span>
                            </div>
                            {cm.isMine && (
                              <button
                                type="button"
                                aria-label="メッセージを削除"
                                onClick={() => void deleteComment(p.id, cm.id)}
                                className="shrink-0 rounded-lg p-1 text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </li>
                        ))}
                      </ul>
                    )}

                    {/* インライン応援メッセージ入力＋絵文字 */}
                    {isComposerOpen && (
                      <div className="space-y-2 rounded-2xl border border-orange-200 bg-orange-50/50 p-3">
                        {emojiOpen && (
                          <div className="grid grid-cols-8 gap-1 rounded-xl border border-slate-200 bg-white p-1.5">
                            {CHAT_EMOJI_OPTIONS.map((emoji) => (
                              <button
                                key={emoji}
                                type="button"
                                onClick={() => setMsgDraft((prev) => `${prev}${emoji}`)}
                                className="flex min-h-10 items-center justify-center rounded-lg text-xl hover:bg-orange-50"
                              >
                                {emoji}
                              </button>
                            ))}
                          </div>
                        )}
                        <form onSubmit={(e) => void sendComment(e, p.id)} className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label="絵文字を開く"
                            onClick={() => setEmojiOpen((v) => !v)}
                            className="flex h-12 w-11 shrink-0 items-center justify-center rounded-xl border border-slate-300 bg-white text-slate-700"
                          >
                            <Smile className="h-5 w-5" />
                          </button>
                          <input
                            value={msgDraft}
                            maxLength={200}
                            onChange={(e) => setMsgDraft(e.target.value)}
                            placeholder="応援メッセージを書く…"
                            className="min-w-0 flex-1 rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
                          />
                          <button
                            type="submit"
                            disabled={!msgDraft.trim() || msgBusy}
                            aria-label="メッセージを送信"
                            className="inline-flex h-12 shrink-0 items-center justify-center gap-1 rounded-xl bg-gradient-to-br from-orange-600 to-orange-700 px-3.5 text-sm font-black text-white disabled:opacity-40"
                          >
                            <Send className="h-4 w-4" />
                            送信
                          </button>
                        </form>
                      </div>
                    )}
                  </div>
                </GlassCard>
              );
            })
          )}
        </div>
      )}

      <StampPickerModal
        post={activePickerPost}
        busy={stampBusy}
        onClose={() => setPickerPostId(null)}
        onToggle={(post, stamp) => void toggleStamp(post, stamp)}
      />
    </div>
  );
}
