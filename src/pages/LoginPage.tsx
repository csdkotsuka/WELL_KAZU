import { Fingerprint, QrCode, ShieldCheck, Smartphone, UserCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Me } from '../../shared/types';
import { Btn, ErrorBanner, GlassCard, Modal } from '../components/ui';
import { ApiClientError, api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { isPasskeySupported, loginWithPasskey } from '../lib/passkey';

interface QuickMember {
  id: string;
  name: string;
  memberCode: string | null;
}

export function LoginPage() {
  const { savedMemberCode, setMe } = useAuth();
  const nav = useNavigate();

  const [quickMembers, setQuickMembers] = useState<QuickMember[]>([]);
  const [memberCode, setMemberCode] = useState(savedMemberCode ?? '');
  const [adminModal, setAdminModal] = useState(false);
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [adminErr, setAdminErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const loadQuick = () => {
      api
        .get<QuickMember[]>('/auth/quick-members')
        .then(setQuickMembers)
        .catch(() => {});
    };
    loadQuick();
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadQuick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  async function onQuickLogin(memberId: string) {
    setErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/quick-login', { memberId });
      setMe(me);
      nav('/m', { replace: true });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'ログインに失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onRelinkSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/relink', { memberCode });
      setMe(me);
      nav('/m', { replace: true });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '会員IDが見つかりません');
    } finally {
      setBusy(false);
    }
  }

  async function onAdminSubmit(e: FormEvent) {
    e.preventDefault();
    setAdminErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/login', { loginId, password });
      setMe(me);
      nav('/t', { replace: true });
    } catch (ex) {
      setAdminErr(ex instanceof ApiClientError ? ex.message : 'ログインに失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onPasskeyLogin() {
    setAdminErr(null);
    setBusy(true);
    try {
      const me = await loginWithPasskey();
      setMe(me);
      nav('/t', { replace: true });
    } catch (ex) {
      setAdminErr(ex instanceof Error ? ex.message : 'Passkey でのログインに失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-8">
      <div className="mb-6 text-center">
        <div className="mx-auto mb-3 flex h-16 w-16 items-center justify-center rounded-3xl bg-slate-900 text-2xl font-black text-white shadow-lg">
          W
        </div>
        <h1 className="text-3xl font-black tracking-tight text-slate-900">WELL_KAZU</h1>
        <p className="mt-1 text-base font-bold text-slate-700">健康体操・トレーニングサポート</p>
      </div>

      <ErrorBanner message={err} />

      <div className="space-y-4">
        {quickMembers.length > 0 && (
          <GlassCard className="space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-sky-800" />
              <h2 className="text-xl font-black text-slate-900">お名前を選んで入る</h2>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              {quickMembers.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  disabled={busy}
                  onClick={() => void onQuickLogin(m.id)}
                  className="flex min-h-14 items-center justify-between rounded-2xl border-2 border-slate-200 bg-white px-4 py-2.5 text-left transition hover:border-slate-900 disabled:opacity-50"
                >
                  <span className="text-lg font-black text-slate-900">{m.name}</span>
                  {m.memberCode && <span className="text-xs font-extrabold text-slate-600">{m.memberCode}</span>}
                </button>
              ))}
            </div>
          </GlassCard>
        )}

        <GlassCard className="space-y-3">
          <div className="flex items-start gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-900">
              <QrCode className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-black text-slate-900">QRコードから入る</h2>
              <p className="mt-1 text-base font-bold leading-relaxed text-slate-800">
                会場のQRコード、または招待QRコードをカメラで読み取ると次回から自動で入れます。
              </p>
            </div>
          </div>
        </GlassCard>

        <GlassCard>
          <form onSubmit={(e) => void onRelinkSubmit(e)} className="space-y-3">
            <div className="flex items-center gap-2">
              <Smartphone className="h-5 w-5 text-slate-800" />
              <h2 className="text-lg font-black text-slate-900">会員IDだけで入る</h2>
            </div>
            <div>
              <label htmlFor="memberCode" className="mb-1.5 block text-base font-extrabold text-slate-800">
                会員ID（例: WL-0001）
              </label>
              <input
                id="memberCode"
                type="text"
                required
                placeholder="WL-0001"
                value={memberCode}
                onChange={(e) => setMemberCode(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-lg font-bold text-slate-900 outline-none focus:border-slate-900"
              />
            </div>
            <Btn type="submit" senior disabled={busy} className="w-full">
              {busy ? '確認中…' : 'この会員IDで入る'}
            </Btn>
          </form>
        </GlassCard>

        <div className="pt-2 text-center">
          <button
            type="button"
            onClick={() => {
              setAdminErr(null);
              setAdminModal(true);
            }}
            className="inline-flex min-h-11 items-center gap-1.5 rounded-2xl px-4 py-2 text-sm font-extrabold text-slate-700 hover:bg-white/70"
          >
            <ShieldCheck className="h-4 w-4" />
            管理者ログイン
          </button>
        </div>
      </div>

      <Modal open={adminModal} title="管理者ログイン" onClose={() => setAdminModal(false)}>
        <div className="mt-4 space-y-4 text-left">
          <ErrorBanner message={adminErr} />

          {isPasskeySupported() && (
            <Btn senior disabled={busy} onClick={() => void onPasskeyLogin()} className="w-full">
              <Fingerprint className="h-6 w-6" />
              Passkey（生体認証）で入る
            </Btn>
          )}

          <div className="relative py-1 text-center">
            <span className="bg-white px-3 text-xs font-extrabold text-slate-600">または ID・パスワード</span>
          </div>

          <form onSubmit={(e) => void onAdminSubmit(e)} className="space-y-3">
            <div>
              <label htmlFor="loginId" className="mb-1 block text-sm font-extrabold text-slate-800">
                ログインID
              </label>
              <input
                id="loginId"
                type="text"
                required
                autoComplete="username"
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1 block text-sm font-extrabold text-slate-800">
                パスワード
              </label>
              <input
                id="password"
                type="password"
                required
                autoComplete="current-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <Btn type="submit" variant="secondary" disabled={busy} className="w-full">
              {busy ? 'ログイン中…' : 'ID・パスワードでログイン'}
            </Btn>
          </form>
        </div>
      </Modal>
    </div>
  );
}
