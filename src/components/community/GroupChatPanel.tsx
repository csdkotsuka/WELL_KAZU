import { ArrowLeft, Calendar, MapPin, MessageCircle, RefreshCw, Send, Smile, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { CHAT_EMOJI_OPTIONS, CHAT_QUICK_REPLIES } from '../../../shared/constants';
import type { ChatMessage, ChatRoom } from '../../../shared/types';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst, formatTimeJst } from '../../lib/format';
import { Btn, ErrorBanner, GlassCard, LoadingCard } from '../ui';
import { MemberAvatar } from './MemberAvatar';

export function GroupChatPanel() {
  const [rooms, setRooms] = useState<ChatRoom[]>([]);
  const [selectedRoom, setSelectedRoom] = useState<ChatRoom | null>(null);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [emojiOpen, setEmojiOpen] = useState(false);
  const [loadingRooms, setLoadingRooms] = useState(true);
  const [loadingMsgs, setLoadingMsgs] = useState(false);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const bottomRef = useRef<HTMLDivElement | null>(null);

  const loadRooms = useCallback(async () => {
    try {
      setErr(null);
      const data = await api.get<ChatRoom[]>('/chat/rooms');
      setRooms(data);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '教室一覧の読み込みに失敗しました');
    } finally {
      setLoadingRooms(false);
    }
  }, []);

  const loadMessages = useCallback(async (eventId: string, scrollToBottom = false) => {
    try {
      setErr(null);
      const data = await api.get<ChatMessage[]>(`/chat/rooms/${eventId}/messages`);
      setMessages(data);
      if (scrollToBottom) {
        setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
      }
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'メッセージの読み込みに失敗しました');
    } finally {
      setLoadingMsgs(false);
    }
  }, []);

  useEffect(() => {
    void loadRooms();
  }, [loadRooms]);

  useEffect(() => {
    if (!selectedRoom) return;
    setLoadingMsgs(true);
    void loadMessages(selectedRoom.eventId, true);
    const timer = window.setInterval(() => {
      void loadMessages(selectedRoom.eventId, false);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [selectedRoom, loadMessages]);

  async function handleSend(e: FormEvent) {
    e.preventDefault();
    if (!selectedRoom || !draft.trim() || sending) return;
    setSending(true);
    setErr(null);
    try {
      const created = await api.post<ChatMessage>(`/chat/rooms/${selectedRoom.eventId}/messages`, {
        message: draft.trim(),
      });
      setMessages((prev) => [...prev, created]);
      setDraft('');
      setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: 'smooth' }), 50);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '送信に失敗しました');
    } finally {
      setSending(false);
    }
  }

  async function handleDelete(messageId: string) {
    if (!selectedRoom) return;
    try {
      setErr(null);
      await api.del(`/chat/rooms/${selectedRoom.eventId}/messages/${messageId}`);
      setMessages((prev) => prev.filter((m) => m.id !== messageId));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '削除に失敗しました');
    }
  }

  if (loadingRooms) return <LoadingCard label="体操の会を読み込んでいます…" />;

  if (!selectedRoom) {
    return (
      <div className="space-y-3">
        <ErrorBanner message={err} />
        <p className="text-base font-bold text-slate-700">
          参加・予約している体操の会ごとに、仲間や先生とおしゃべりできます。
        </p>

        {rooms.length === 0 ? (
          <GlassCard className="space-y-4 p-7 text-center">
            <p className="text-lg font-bold text-slate-800">
              参加中の体操の会がまだありません。
            </p>
            <Link to="/m/events" className="inline-block">
              <Btn senior variant="primary">
                体操の会を予約する
              </Btn>
            </Link>
          </GlassCard>
        ) : (
          rooms.map((room) => (
            <button
              key={room.eventId}
              type="button"
              onClick={() => setSelectedRoom(room)}
              className="w-full text-left transition active:scale-[0.99]"
            >
              <GlassCard className="space-y-2.5 hover:border-slate-900">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="text-xl font-black text-slate-900">{room.title}</h2>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-sky-100 px-3 py-1 text-sm font-black text-sky-950">
                    <Users className="h-4 w-4" />
                    {room.participantCount}人
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-bold text-slate-700">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-4 w-4" />
                    {formatDateTimeJst(room.startAt)}
                  </span>
                  {room.venue && (
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      {room.venue}
                    </span>
                  )}
                </div>

                <div className="rounded-2xl bg-slate-100/90 px-3.5 py-2.5 text-base font-bold text-slate-800">
                  {room.lastMessage ? (
                    <p className="truncate">
                      <span className="font-black text-slate-900">{room.lastMessage.senderName}：</span>
                      {room.lastMessage.message}
                    </p>
                  ) : (
                    <p className="inline-flex items-center gap-1.5 text-slate-700">
                      <MessageCircle className="h-4 w-4" />
                      タップして最初のメッセージを送ってみましょう
                    </p>
                  )}
                </div>
              </GlassCard>
            </button>
          ))
        )}
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <ErrorBanner message={err} />

      <GlassCard className="flex items-center justify-between gap-2 p-3.5">
        <button
          type="button"
          onClick={() => {
            setSelectedRoom(null);
            void loadRooms();
          }}
          className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl bg-slate-100 px-3.5 text-base font-black text-slate-900 hover:bg-slate-200"
        >
          <ArrowLeft className="h-5 w-5" />
          一覧へ
        </button>

        <div className="min-w-0 flex-1 px-1">
          <h2 className="truncate text-lg font-black text-slate-900">{selectedRoom.title}</h2>
          <p className="text-sm font-bold text-slate-700">{selectedRoom.participantCount}人が参加</p>
        </div>

        <button
          type="button"
          aria-label="最新のメッセージを読み込む"
          onClick={() => void loadMessages(selectedRoom.eventId, true)}
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-slate-100 text-slate-900 hover:bg-slate-200"
        >
          <RefreshCw className="h-5 w-5" />
        </button>
      </GlassCard>

      <GlassCard className="space-y-4 p-4">
        <div className="max-h-[48dvh] space-y-4 overflow-y-auto pr-1">
          {loadingMsgs ? (
            <p className="py-8 text-center text-base font-bold text-slate-700">メッセージを読み込んでいます…</p>
          ) : messages.length === 0 ? (
            <p className="py-8 text-center text-base font-bold text-slate-700">
              まだメッセージがありません。あいさつを送ってみましょう！
            </p>
          ) : (
            messages.map((m) => (
              <div key={m.id} className={`flex flex-col gap-1 ${m.isMine ? 'items-end' : 'items-start'}`}>
                {!m.isMine && (
                  <div className="flex items-center gap-2 pl-1">
                    <MemberAvatar name={m.senderName} seed={m.senderId} size="sm" />
                    <span className="text-sm font-black text-slate-800">{m.senderName} さん</span>
                    {m.senderRole === 'therapist' && (
                      <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-sm font-black text-emerald-950">
                        先生
                      </span>
                    )}
                  </div>
                )}

                <div className={`flex max-w-[88%] items-end gap-2 ${m.isMine ? 'flex-row-reverse' : 'flex-row'}`}>
                  <div
                    className={`rounded-3xl px-4 py-3 text-lg leading-relaxed font-bold shadow-xs ${
                      m.isMine
                        ? 'rounded-br-md bg-gradient-to-br from-orange-600 to-orange-700 text-white'
                        : 'rounded-bl-md border border-slate-200 bg-white text-slate-900'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words">{m.message}</p>
                  </div>

                  <div className="flex shrink-0 flex-col items-center gap-1">
                    <span className="text-sm font-bold text-slate-600">{formatTimeJst(m.createdAt)}</span>
                    {m.isMine && (
                      <button
                        type="button"
                        aria-label="メッセージを削除"
                        onClick={() => void handleDelete(m.id)}
                        className="flex h-10 w-10 items-center justify-center rounded-xl text-slate-600 hover:bg-rose-50 hover:text-rose-800"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    )}
                  </div>
                </div>
              </div>
            ))
          )}
          <div ref={bottomRef} />
        </div>

        {/* ワンタップ定型文 */}
        <div className="space-y-1.5 border-t border-slate-200/80 pt-3">
          <p className="text-sm font-extrabold text-slate-700">タップして入力：</p>
          <div className="flex flex-wrap gap-2">
            {CHAT_QUICK_REPLIES.map((phrase) => (
              <button
                key={phrase}
                type="button"
                onClick={() => setDraft((prev) => (prev ? `${prev} ${phrase}` : phrase))}
                className="min-h-12 rounded-2xl border border-slate-300 bg-white px-3.5 py-2 text-base font-extrabold text-slate-900 hover:bg-slate-100 active:scale-[0.98]"
              >
                {phrase}
              </button>
            ))}
          </div>
        </div>

        {/* 絵文字ピッカー */}
        {emojiOpen && (
          <div
            role="group"
            aria-label="絵文字を選ぶ"
            className="grid grid-cols-8 gap-1 rounded-2xl border border-slate-200 bg-slate-50/95 p-2"
          >
            {CHAT_EMOJI_OPTIONS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                onClick={() => setDraft((prev) => `${prev}${emoji}`)}
                aria-label={`絵文字 ${emoji} を入力`}
                className="flex min-h-11 items-center justify-center rounded-xl text-2xl transition hover:bg-white active:scale-95"
              >
                {emoji}
              </button>
            ))}
          </div>
        )}

        {/* メッセージ送信フォーム */}
        <form onSubmit={(e) => void handleSend(e)} className="flex items-end gap-2">
          <button
            type="button"
            aria-label="絵文字を開く"
            aria-expanded={emojiOpen}
            onClick={() => setEmojiOpen((v) => !v)}
            className={`flex h-14 w-12 shrink-0 items-center justify-center rounded-2xl border-2 transition ${
              emojiOpen
                ? 'border-orange-600 bg-orange-50 text-orange-800'
                : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
            }`}
          >
            <Smile className="h-6 w-6" />
          </button>
          <div className="flex-1">
            <label htmlFor="group-chat-input" className="sr-only">
              メッセージを入力
            </label>
            <textarea
              id="group-chat-input"
              rows={2}
              maxLength={400}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="仲間へメッセージを書く…"
              className="w-full resize-none rounded-2xl border-2 border-slate-300 bg-white px-4 py-2.5 text-lg font-bold text-slate-900 placeholder:text-slate-600 focus:border-orange-600 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={!draft.trim() || sending}
            aria-label="メッセージを送信"
            className="inline-flex min-h-14 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-gradient-to-br from-orange-600 to-orange-700 px-5 text-lg font-black text-white shadow-sm transition hover:opacity-95 disabled:opacity-40"
          >
            <Send className="h-5 w-5" />
            <span>送信</span>
          </button>
        </form>
      </GlassCard>
    </div>
  );
}
