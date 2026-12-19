import { Fingerprint, LogOut, RefreshCw, Settings, Trash2, User } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { Btn, ErrorBanner, GlassCard, PageHeader } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { formatDateJst } from '../../lib/format';
import { isPasskeySupported, registerPasskey } from '../../lib/passkey';
import { refreshPwaApp } from '../../lib/pwa';

interface PasskeyItem {
  id: string;
  label: string | null;
  created_at: string;
}

export function TherapistSettingsPage() {
  const { me, logout } = useAuth();
  const [passkeys, setPasskeys] = useState<PasskeyItem[]>([]);
  const [pkMsg, setPkMsg] = useState<string | null>(null);
  const [busyPk, setBusyPk] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const loadPasskeys = useCallback(async () => {
    try {
      setPasskeys(await api.get<PasskeyItem[]>('/auth/passkeys'));
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'Passkey情報の読み込みに失敗しました');
    }
  }, []);

  useEffect(() => {
    void loadPasskeys();
  }, [loadPasskeys]);

  async function onAddPasskey() {
    setErr(null);
    setPkMsg(null);
    setBusyPk(true);
    try {
      await registerPasskey();
      setPkMsg('この端末の Passkey を登録しました。次回から生体認証でログインできます。');
      await loadPasskeys();
    } catch (ex) {
      setErr(ex instanceof Error ? ex.message : 'Passkey 登録に失敗しました');
    } finally {
      setBusyPk(false);
    }
  }

  async function onDeletePasskey(id: string) {
    setErr(null);
    try {
      await api.del(`/auth/passkeys/${encodeURIComponent(id)}`);
      await loadPasskeys();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '削除に失敗しました');
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="管理者設定"
        subtitle="アカウント情報・生体認証（Passkey）・アプリの更新"
      />

      <ErrorBanner message={err} />

      {/* ログイン中のアカウント */}
      <GlassCard className="space-y-2">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
          <User className="h-5 w-5 text-sky-700" />
          ログイン中の管理者
        </h2>
        <div className="rounded-2xl bg-white/85 p-4">
          <p className="text-xl font-black text-slate-900">{me?.name ?? '-'}</p>
          <p className="mt-0.5 text-sm font-bold text-slate-700">表示名: {me?.nickname ?? me?.name ?? '-'}</p>
        </div>
      </GlassCard>

      {/* Passkey（生体認証）管理 */}
      <GlassCard className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Fingerprint className="h-5 w-5 text-sky-700" />
              Passkey（生体認証ログイン）
            </h2>
            <p className="text-sm font-bold text-slate-700">
              登録すると次回から Face ID / Touch ID でログインできます（WebAuthn対応）。
            </p>
          </div>
          {isPasskeySupported() && (
            <Btn disabled={busyPk} onClick={() => void onAddPasskey()}>
              <Fingerprint className="h-4 w-4" />
              {busyPk ? '登録中…' : 'この端末を登録'}
            </Btn>
          )}
        </div>

        {pkMsg && <p className="rounded-2xl bg-emerald-100 p-3 text-sm font-black text-emerald-950">{pkMsg}</p>}

        {passkeys.length === 0 ? (
          <p className="text-sm font-bold text-slate-600">まだ Passkey は登録されていません。</p>
        ) : (
          <ul className="space-y-2">
            {passkeys.map((pk) => (
              <li
                key={pk.id}
                className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white/90 px-4 py-3 text-sm font-bold text-slate-900"
              >
                <span>
                  {pk.label ?? 'Passkey 端末'}（登録: {formatDateJst(pk.created_at)}）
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

      {/* アプリの更新・ログアウト */}
      <GlassCard className="space-y-3">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
          <Settings className="h-5 w-5 text-sky-700" />
          アプリ管理
        </h2>
        <div className="flex flex-wrap gap-3">
          <Btn
            variant="secondary"
            disabled={updating}
            onClick={() => {
              setUpdating(true);
              void refreshPwaApp();
            }}
          >
            <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
            {updating ? '更新中…' : 'アプリを最新に更新'}
          </Btn>
          <Btn variant="secondary" onClick={() => void logout()}>
            <LogOut className="h-4 w-4" />
            ログアウト
          </Btn>
        </div>
      </GlassCard>
    </div>
  );
}
