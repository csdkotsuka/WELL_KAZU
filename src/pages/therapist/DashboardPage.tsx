import { AlertTriangle, Calendar, CheckCircle2, Fingerprint, Plus, Sparkles, Trash2, Users } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import type { DashboardData } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateJst, formatDateTimeJst } from '../../lib/format';
import { isPasskeySupported, registerPasskey } from '../../lib/passkey';

interface PasskeyItem {
  id: string;
  label: string | null;
  created_at: string;
}

export function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [pkMsg, setPkMsg] = useState<string | null>(null);
  const [busyPk, setBusyPk] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [d, pks] = await Promise.all([
        api.get<DashboardData>('/dashboard'),
        api.get<PasskeyItem[]>('/auth/passkeys'),
      ]);
      setData(d);
      setPasskeys(pks);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function onAddPasskey() {
    setErr(null);
    setPkMsg(null);
    setBusyPk(true);
    try {
      await registerPasskey();
      setPkMsg('この端末の Passkey を登録しました。次回から生体認証でログインできます。');
      await load();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Passkey 登録に失敗しました');
    } finally {
      setBusyPk(false);
    }
  }

  async function onDeletePasskey(id: string) {
    await api.del(`/auth/passkeys/${encodeURIComponent(id)}`);
    await load();
  }

  if (err && !data) return <ErrorBanner message={err} />;
  if (!data) return <LoadingCard />;

  return (
    <div className="space-y-6">
      <PageHeader
        title="管理者ダッシュボード"
        subtitle={`AIエンジン: ${data.model}（${data.aiMode === 'gemini' ? 'Gemini API接続中' : 'デモモック動作'}）`}
        action={
          <Link to="/t/events">
            <Btn>
              <Plus className="h-4 w-4" />
              イベント管理
            </Btn>
          </Link>
        }
      />

      <ErrorBanner message={err} />

      <div className="grid gap-5 md:grid-cols-2">
        {/* 本日のイベント */}
        <GlassCard className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Calendar className="h-5 w-5 text-sky-700" />
              本日のイベント
            </h2>
            <Link to="/t/events" className="text-sm font-extrabold text-sky-800 underline">
              すべて見る
            </Link>
          </div>
          {data.todayEvents.length === 0 ? (
            <p className="text-base font-bold text-slate-700">本日のイベントはありません。</p>
          ) : (
            <ul className="space-y-3">
              {data.todayEvents.map((ev) => (
                <li key={ev.id} className="rounded-2xl border border-slate-200/80 bg-white/90 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="inline-block rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-extrabold text-sky-900">
                        {ev.type === 'group' ? '集団体操' : 'パーソナル'}
                      </span>
                      <h3 className="mt-1 text-lg font-black text-slate-900">{ev.title}</h3>
                      <p className="text-sm font-bold text-slate-700">
                        {formatDateTimeJst(ev.startAt)} / {ev.venue ?? '会場未定'}
                      </p>
                      <p className="mt-1 text-sm font-extrabold text-slate-800">
                        出席 {ev.attendedCount} 名 / 予約 {ev.reservedCount} 名（定員 {ev.capacity}）
                      </p>
                    </div>
                    <Link to={`/t/events/${ev.id}`}>
                      <Btn>開く</Btn>
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </GlassCard>

        {/* 要確認・アラート */}
        <GlassCard className="space-y-4">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <AlertTriangle className="h-5 w-5 text-amber-700" />
            要確認の参加者
          </h2>

          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
              <Sparkles className="h-4 w-4 text-violet-700" />
              AIリスクタグ提案（未承認）
            </h3>
            {data.pendingSuggestions.length === 0 ? (
              <p className="mt-1 text-sm font-bold text-slate-600">未承認の提案はありません。</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {data.pendingSuggestions.map((p) => (
                  <li key={p.memberId}>
                    <Link
                      to={`/t/members/${p.memberId}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl border border-amber-400 bg-amber-50 px-3 py-1.5 text-sm font-extrabold text-amber-950"
                    >
                      {p.name}（{p.count}件）
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div>
            <h3 className="flex items-center gap-1.5 text-sm font-extrabold text-slate-800">
              <Users className="h-4 w-4 text-slate-700" />
              直近7日間の自主トレ実施が少ない方
            </h3>
            {data.lowAdherence.length === 0 ? (
              <p className="mt-1 text-sm font-bold text-slate-600">該当者はいません。</p>
            ) : (
              <ul className="mt-2 flex flex-wrap gap-2">
                {data.lowAdherence.map((p) => (
                  <li key={p.memberId}>
                    <Link
                      to={`/t/members/${p.memberId}`}
                      className="inline-flex min-h-10 items-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-extrabold text-slate-900"
                    >
                      {p.name}（{p.doneDays}日/週）
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </GlassCard>
      </div>

      {/* 管理者 Passkey 管理 */}
      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Fingerprint className="h-5 w-5 text-slate-900" />
              管理者 Passkey（生体認証ログイン）
            </h2>
            <p className="text-sm font-bold text-slate-700">
              2人の管理者それぞれのスマホ・PCで登録すると、次回からパスワードなしで入れます。
            </p>
          </div>
          {isPasskeySupported() && (
            <Btn disabled={busyPk} onClick={() => void onAddPasskey()}>
              <Fingerprint className="h-4 w-4" />
              {busyPk ? '登録中…' : 'この端末を Passkey 登録'}
            </Btn>
          )}
        </div>

        {pkMsg && (
          <p className="flex items-center gap-1.5 rounded-2xl bg-emerald-100 p-3 text-sm font-black text-emerald-950">
            <CheckCircle2 className="h-4 w-4" />
            {pkMsg}
          </p>
        )}

        {passkeys.length > 0 && (
          <ul className="space-y-2">
            {passkeys.map((pk) => (
              <li key={pk.id} className="flex items-center justify-between rounded-2xl bg-white/90 px-4 py-2.5 text-sm font-bold">
                <span>
                  {pk.label ?? 'Passkey'}（登録: {formatDateJst(pk.created_at)}）
                </span>
                <button
                  type="button"
                  aria-label="Passkeyを削除"
                  onClick={() => void onDeletePasskey(pk.id)}
                  className="rounded-xl p-2 text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </div>
  );
}
