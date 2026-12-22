import { CheckCircle2, Search, Sparkles, UserCheck, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { Me, QrEventInfo, QrInviteInfo } from '../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard } from '../components/ui';
import { ApiClientError, api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { formatDateTimeJst } from '../lib/format';

interface QuickMember {
  id: string;
  name: string;
  memberCode: string | null;
}

export function QrEntryPage({ mode }: { mode: 'event' | 'invite' }) {
  const { token, code } = useParams();
  const nav = useNavigate();
  const { setMe } = useAuth();

  const [eventInfo, setEventInfo] = useState<QrEventInfo | null>(null);
  const [inviteInfo, setInviteInfo] = useState<QrInviteInfo | null>(null);
  const [quickMembers, setQuickMembers] = useState<QuickMember[]>([]);
  const [entryTab, setEntryTab] = useState<'existing' | 'new'>('existing');
  const [showSwitchMember, setShowSwitchMember] = useState(false);
  const [searchQ, setSearchQ] = useState('');

  const [loading, setLoading] = useState(true);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // 初回登録フォーム
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');
  const [birthDate, setBirthDate] = useState('');

  // 完了表示（会員IDの発行通知）
  const [issuedMe, setIssuedMe] = useState<Me | null>(null);
  const [checkedInMsg, setCheckedInMsg] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        if (mode === 'event' && token) {
          const [data, members] = await Promise.all([
            api.get<QrEventInfo>(`/auth/qr/event/${encodeURIComponent(token)}`),
            api.get<QuickMember[]>('/auth/quick-members').catch(() => [] as QuickMember[]),
          ]);
          if (!active) return;
          setEventInfo(data);
          setQuickMembers(members);
          if (members.length === 0) {
            setEntryTab('new');
          }
          if (data.linkedMember) {
            setMe(data.linkedMember);
          }
        } else if (mode === 'invite' && code) {
          const data = await api.get<QrInviteInfo>(`/auth/qr/invite/${encodeURIComponent(code)}`);
          if (!active) return;
          setInviteInfo(data);
        }
      } catch (ex) {
        if (active) setErr(ex instanceof ApiClientError ? ex.message : 'QRコードの読み込みに失敗しました');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [mode, token, code, setMe]);

  async function onRegister(e: FormEvent) {
    e.preventDefault();
    if (!token) return;
    setErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/qr/register', {
        eventToken: token,
        name,
        nickname: nickname || undefined,
        birthDate: birthDate || null,
      });
      setMe(me);
      setIssuedMe(me);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '登録に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onExistingCheckin(memberId: string) {
    if (!token) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await api.post<{ me: Me | null; title: string }>('/auth/qr/checkin-existing', {
        eventToken: token,
        memberId,
      });
      if (res.me) {
        setMe(res.me);
        setEventInfo((prev) =>
          prev ? { ...prev, linkedMember: res.me, participantStatus: 'attended' } : prev,
        );
      }
      setShowSwitchMember(false);
      setCheckedInMsg(`「${res.title}」の受付が完了しました！`);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '受付に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onInviteLink() {
    if (!code) return;
    setErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/qr/link', { inviteCode: code });
      setMe(me);
      setIssuedMe(me);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '連携に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onCheckin() {
    if (!token) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await api.post<{ title: string }>(`/checkin/${encodeURIComponent(token)}`);
      setCheckedInMsg(`「${res.title}」の受付が完了しました！`);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '受付に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <LoadingCard label="QRコードを確認しています…" />
      </div>
    );
  }

  if (issuedMe) {
    return (
      <div className="mx-auto max-w-lg px-4 py-10">
        <GlassCard className="space-y-5 text-center">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-900">
            <Sparkles className="h-9 w-9" />
          </div>
          <h1 className="text-2xl font-black text-slate-900">{issuedMe.name} さん、ようこそ！</h1>
          <div className="rounded-3xl border-2 border-slate-900 bg-white p-5">
            <p className="text-sm font-extrabold text-slate-700">あなたの会員ID</p>
            <p className="mt-1 text-4xl font-black tracking-wider text-slate-900">{issuedMe.memberCode}</p>
          </div>
          <p className="text-base font-bold leading-relaxed text-slate-800">
            出席登録が完了しました！このスマホにあなたのIDを記憶しましたので、次回からはQRコードを読むだけで出席できます。
          </p>
          <Btn senior className="w-full" onClick={() => nav('/m', { replace: true })}>
            今日の自主トレを見る
          </Btn>
        </GlassCard>
      </div>
    );
  }

  const trimmedQ = searchQ.trim().toLowerCase();
  const filteredMembers = trimmedQ
    ? quickMembers.filter(
        (m) =>
          m.name.toLowerCase().includes(trimmedQ) ||
          (m.memberCode?.toLowerCase().includes(trimmedQ) ?? false),
      )
    : quickMembers;

  return (
    <div className="mx-auto max-w-lg space-y-4 px-4 py-8">
      <ErrorBanner message={err} />

      {mode === 'event' && eventInfo && (
        <>
          <GlassCard className="space-y-2">
            <p className="text-sm font-extrabold text-sky-900">イベント受付</p>
            <h1 className="text-2xl font-black text-slate-900">{eventInfo.event.title}</h1>
            <p className="text-base font-bold text-slate-700">{formatDateTimeJst(eventInfo.event.startAt)}</p>
            {eventInfo.event.venue && <p className="text-base font-bold text-slate-700">会場: {eventInfo.event.venue}</p>}
          </GlassCard>

          {eventInfo.linkedMember && !showSwitchMember ? (
            <GlassCard className="space-y-4 text-center">
              <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-sky-100 text-sky-900">
                <UserCheck className="h-8 w-8" />
              </div>
              <h2 className="text-xl font-black text-slate-900">
                {eventInfo.linkedMember.name} さん（{eventInfo.linkedMember.memberCode}）
              </h2>
              {checkedInMsg || eventInfo.participantStatus === 'attended' ? (
                <div className="space-y-4">
                  <div className="flex items-center justify-center gap-2 rounded-2xl bg-emerald-100 p-4 text-lg font-black text-emerald-950">
                    <CheckCircle2 className="h-6 w-6 shrink-0" />
                    <span>{checkedInMsg ?? '本日の受付は完了しています'}</span>
                  </div>
                  <Btn senior className="w-full" onClick={() => nav('/m', { replace: true })}>
                    マイページへ進む
                  </Btn>
                </div>
              ) : (
                <Btn senior className="w-full" disabled={busy} onClick={() => void onCheckin()}>
                  {busy ? '受付中…' : 'タップして出席する'}
                </Btn>
              )}

              <button
                type="button"
                onClick={() => {
                  setCheckedInMsg(null);
                  setShowSwitchMember(true);
                }}
                className="text-sm font-extrabold text-slate-600 underline hover:text-slate-900"
              >
                別の方として受付する
              </button>
            </GlassCard>
          ) : (
            <div className="space-y-4">
              {/* 登録済み / 初参加 切り替えタブ */}
              <div className="grid grid-cols-2 gap-2 rounded-3xl bg-white/80 p-1.5 shadow-xs">
                <button
                  type="button"
                  onClick={() => setEntryTab('existing')}
                  className={`flex min-h-14 items-center justify-center gap-1.5 rounded-2xl px-2 text-base font-black transition ${
                    entryTab === 'existing'
                      ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
                      : 'text-slate-800'
                  }`}
                >
                  <UserCheck className="h-5 w-5 shrink-0" />
                  <span>登録済みの方</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEntryTab('new')}
                  className={`flex min-h-14 items-center justify-center gap-1.5 rounded-2xl px-2 text-base font-black transition ${
                    entryTab === 'new'
                      ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
                      : 'text-slate-800'
                  }`}
                >
                  <UserPlus className="h-5 w-5 shrink-0" />
                  <span>初参加の方</span>
                </button>
              </div>

              {entryTab === 'existing' ? (
                <GlassCard className="space-y-3">
                  <h2 className="text-xl font-black text-slate-900">お名前を選んで出席</h2>
                  <p className="text-base font-bold text-slate-700">
                    タップするだけで出席登録が完了します。
                  </p>

                  <div className="relative">
                    <Search className="pointer-events-none absolute top-3.5 left-3.5 h-5 w-5 text-slate-500" />
                    <input
                      aria-label="お名前で検索"
                      type="text"
                      value={searchQ}
                      onChange={(e) => setSearchQ(e.target.value)}
                      placeholder="お名前・会員IDでさがす"
                      className="w-full rounded-2xl border border-slate-300 bg-white py-3 pr-4 pl-11 text-lg font-bold text-slate-900 outline-none focus:border-slate-900"
                    />
                  </div>

                  {filteredMembers.length === 0 ? (
                    <div className="space-y-3 rounded-2xl bg-slate-50 p-4 text-center">
                      <p className="text-base font-bold text-slate-700">該当するお名前が見つかりませんでした。</p>
                      <Btn variant="secondary" onClick={() => setEntryTab('new')} className="w-full">
                        初参加として新規登録する
                      </Btn>
                    </div>
                  ) : (
                    <div className="grid max-h-[380px] gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
                      {filteredMembers.map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          disabled={busy}
                          onClick={() => void onExistingCheckin(m.id)}
                          className="flex min-h-14 items-center justify-between rounded-2xl border-2 border-slate-200 bg-white px-4 py-2.5 text-left transition hover:border-orange-600 disabled:opacity-50"
                        >
                          <span className="text-lg font-black text-slate-900">{m.name}</span>
                          {m.memberCode && <span className="text-xs font-extrabold text-slate-600">{m.memberCode}</span>}
                        </button>
                      ))}
                    </div>
                  )}
                </GlassCard>
              ) : (
                <GlassCard>
                  <form onSubmit={(e) => void onRegister(e)} className="space-y-4">
                    <h2 className="text-xl font-black text-slate-900">はじめましての方（初回登録）</h2>
                    <p className="text-base font-bold text-slate-700">
                      お名前を入力すると新規登録され、そのまま出席登録が完了します。
                    </p>
                    <div>
                      <label htmlFor="qr-name" className="mb-1.5 block text-base font-extrabold text-slate-800">
                        お名前（必須）
                      </label>
                      <input
                        id="qr-name"
                        type="text"
                        required
                        placeholder="山田 花子"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-lg font-bold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="qr-nick" className="mb-1.5 block text-base font-extrabold text-slate-800">
                        ニックネーム（任意）
                      </label>
                      <input
                        id="qr-nick"
                        type="text"
                        placeholder="はなこ"
                        value={nickname}
                        onChange={(e) => setNickname(e.target.value)}
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-lg font-bold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </div>
                    <div>
                      <label htmlFor="qr-birth" className="mb-1.5 block text-base font-extrabold text-slate-800">
                        生年月日（任意）
                      </label>
                      <input
                        id="qr-birth"
                        type="date"
                        value={birthDate}
                        onChange={(e) => setBirthDate(e.target.value)}
                        className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-lg font-bold text-slate-900 outline-none focus:border-slate-900"
                      />
                    </div>
                    <Btn type="submit" senior disabled={busy} className="w-full">
                      {busy ? '登録中…' : '登録して出席する'}
                    </Btn>
                  </form>
                </GlassCard>
              )}
            </div>
          )}
        </>
      )}

      {mode === 'invite' && inviteInfo && (
        <GlassCard className="space-y-4 text-center">
          <p className="text-sm font-extrabold text-sky-900">参加者ご招待</p>
          <h1 className="text-2xl font-black text-slate-900">{inviteInfo.memberName} さん</h1>
          <p className="text-base font-bold text-slate-700">
            会員ID：<span className="font-black text-slate-900">{inviteInfo.memberCode}</span>
          </p>
          <p className="text-base font-bold leading-relaxed text-slate-800">
            下のボタンを押すと、このスマホにあなたのIDが連携され、次回からは自動で開けます。
          </p>
          <Btn senior className="w-full" disabled={busy} onClick={() => void onInviteLink()}>
            {busy ? '連携中…' : 'このスマホと連携してはじめる'}
          </Btn>
        </GlassCard>
      )}
    </div>
  );
}
