import { ChevronDown, Fingerprint, Mail, QrCode, ShieldCheck, UserCheck } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { AuthProvidersStatus, Me } from '../../shared/types';
import { Btn, ErrorBanner, GlassCard, Modal } from '../components/ui';
import { ApiClientError, api } from '../lib/api';
import { useAuth } from '../lib/authContext';
import { adminMemberDisplayName } from '../lib/format';
import { isPasskeySupported, loginWithPasskey } from '../lib/passkey';

function LineIcon() {
  return (
    <svg className="h-7 w-7 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#FFFFFF"
        d="M19.365 9.863c.349 0 .63.285.63.631 0 .345-.281.63-.63.63H17.61v1.125h1.755c.349 0 .63.283.63.63 0 .344-.281.629-.63.629h-2.386c-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.627-.63h2.386c.349 0 .63.285.63.63 0 .349-.281.63-.63.63H17.61v1.125h1.755zm-3.855 3.016c0 .27-.174.51-.432.596-.064.021-.133.031-.199.031-.211 0-.391-.09-.51-.25l-2.443-3.317v2.94c0 .344-.279.629-.631.629-.346 0-.626-.285-.626-.629V8.108c0-.27.173-.51.43-.595.06-.023.136-.033.194-.033.195 0 .375.104.495.254l2.462 3.33V8.108c0-.345.282-.63.63-.63.345 0 .63.285.63.63v4.771zm-5.741 0c0 .344-.282.629-.631.629-.345 0-.627-.285-.627-.629V8.108c0-.345.282-.63.627-.63.349 0 .631.285.631.63v4.771zm-2.466.629H4.917c-.345 0-.63-.285-.63-.629V8.108c0-.345.285-.63.63-.63.348 0 .63.285.63.63v4.141h1.756c.348 0 .629.283.629.63 0 .344-.281.629-.629.629M24 10.314C24 4.943 18.615.572 12 .572S0 4.943 0 10.314c0 4.811 4.27 8.842 10.035 9.608.391.082.923.258 1.058.59.12.301.079.766.038 1.08l-.164 1.02c-.045.301-.24 1.186 1.049.645 1.291-.539 6.916-4.078 9.436-6.975C23.176 14.393 24 12.458 24 10.314"
      />
    </svg>
  );
}

function GoogleIcon() {
  return (
    <svg className="h-6 w-6 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
      />
    </svg>
  );
}

interface QuickMember {
  id: string;
  name: string;
  nickname: string | null;
  memberCode: string | null;
}

export function LoginPage() {
  const { setMe } = useAuth();
  const nav = useNavigate();
  const [searchParams] = useSearchParams();

  const [providers, setProviders] = useState<AuthProvidersStatus>({
    line: false,
    google: false,
    lineOfficialUrl: null,
    mailConfigured: false,
  });
  const [quickMembers, setQuickMembers] = useState<QuickMember[]>([]);
  const [selectedMemberId, setSelectedMemberId] = useState('');

  // メール＋パスワード（ログイン / 新規登録）
  const [emailTab, setEmailTab] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [nickname, setNickname] = useState('');

  // 管理者モーダル
  const [adminModal, setAdminModal] = useState(false);
  const [loginId, setLoginId] = useState('');
  const [adminPassword, setAdminPassword] = useState('');

  const [err, setErr] = useState<string | null>(() => searchParams.get('oauth_error'));
  const [adminErr, setAdminErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api
      .get<AuthProvidersStatus>('/auth/providers')
      .then(setProviders)
      .catch(() => {});

    const loadQuick = () => {
      api
        .get<QuickMember[]>('/auth/quick-members')
        .then((list) => {
          setQuickMembers(list);
          setSelectedMemberId((prev) => prev || list[0]?.id || '');
        })
        .catch(() => {});
    };
    loadQuick();
    const onVisible = () => {
      if (document.visibilityState === 'visible') loadQuick();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, []);

  async function onEmailSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const me =
        emailTab === 'login'
          ? await api.post<Me>('/auth/email/login', { email, password })
          : await api.post<Me>('/auth/email/register', {
              email,
              password,
              name,
              ...(nickname.trim() ? { nickname: nickname.trim() } : {}),
            });
      setMe(me);
      nav('/m', { replace: true });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'ログインに失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onQuickLogin() {
    if (!selectedMemberId) return;
    setErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/quick-login', { memberId: selectedMemberId });
      setMe(me);
      nav('/m', { replace: true });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'ログインに失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onAdminSubmit(e: FormEvent) {
    e.preventDefault();
    setAdminErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/login', { loginId, password: adminPassword });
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
        <img
          src="/logo.png"
          alt="WELL_KAZU"
          className="mx-auto mb-3 h-20 w-20 rounded-3xl object-contain shadow-lg"
        />
        <h1 className="text-3xl font-black tracking-tight text-slate-900">WELL_KAZU</h1>
        <p className="mt-1 text-base font-bold text-slate-700">健康体操・トレーニングサポート</p>
      </div>

      <ErrorBanner message={err} />

      <div className="space-y-4">
        {/* SNS ログイン（LINE / Google） */}
        <GlassCard className="space-y-3">
          <h2 className="text-center text-xl font-black text-slate-900">かんたんログイン</h2>

          <a
            href="/api/auth/oauth/line/start"
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl bg-[#06C755] px-5 py-3 text-lg font-extrabold text-white shadow-sm transition hover:brightness-95 focus-visible:ring-4 focus-visible:ring-emerald-300"
          >
            <LineIcon />
            <span>LINE でログイン</span>
            {!providers.line && (
              <span className="rounded-full bg-white/25 px-2 py-0.5 text-xs font-extrabold">準備中</span>
            )}
          </a>

          <a
            href="/api/auth/oauth/google/start"
            className="flex min-h-16 w-full items-center justify-center gap-3 rounded-2xl border-2 border-slate-300 bg-white px-5 py-3 text-lg font-extrabold text-slate-900 shadow-sm transition hover:border-slate-500 focus-visible:ring-4 focus-visible:ring-sky-300"
          >
            <GoogleIcon />
            <span>Google でログイン</span>
            {!providers.google && (
              <span className="rounded-full bg-slate-200 px-2 py-0.5 text-xs font-extrabold text-slate-700">
                準備中
              </span>
            )}
          </a>
        </GlassCard>

        {/* メールアドレス＋パスワード */}
        <GlassCard className="space-y-4">
          <div className="flex items-center gap-2">
            <Mail className="h-5 w-5 text-slate-800" />
            <h2 className="text-xl font-black text-slate-900">メールアドレスで入る</h2>
          </div>

          <div className="grid grid-cols-2 gap-2 rounded-2xl bg-slate-100 p-1" role="tablist" aria-label="ログイン方法切替">
            <button
              type="button"
              role="tab"
              aria-selected={emailTab === 'login'}
              onClick={() => {
                setEmailTab('login');
                setErr(null);
              }}
              className={`min-h-12 rounded-xl text-base font-extrabold transition ${
                emailTab === 'login' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-700'
              }`}
            >
              ログイン
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={emailTab === 'register'}
              onClick={() => {
                setEmailTab('register');
                setErr(null);
              }}
              className={`min-h-12 rounded-xl text-base font-extrabold transition ${
                emailTab === 'register' ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-700'
              }`}
            >
              はじめて登録
            </button>
          </div>

          <form onSubmit={(e) => void onEmailSubmit(e)} className="space-y-3">
            {emailTab === 'register' && (
              <>
                <div>
                  <label htmlFor="reg-name" className="mb-1 block text-base font-extrabold text-slate-800">
                    お名前（フルネーム）
                  </label>
                  <input
                    id="reg-name"
                    type="text"
                    required
                    placeholder="例：山田 花子"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900 outline-none focus:border-slate-900 focus-visible:ring-4 focus-visible:ring-sky-200"
                  />
                </div>
                <div>
                  <label htmlFor="reg-nickname" className="mb-1 block text-base font-extrabold text-slate-800">
                    ニックネーム（画面に表示されます）
                  </label>
                  <input
                    id="reg-nickname"
                    type="text"
                    placeholder="例：はなこ"
                    value={nickname}
                    onChange={(e) => setNickname(e.target.value)}
                    className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900 outline-none focus:border-slate-900 focus-visible:ring-4 focus-visible:ring-sky-200"
                  />
                </div>
              </>
            )}

            <div>
              <label htmlFor="email" className="mb-1 block text-base font-extrabold text-slate-800">
                メールアドレス
              </label>
              <input
                id="email"
                type="email"
                inputMode="email"
                required
                autoComplete="email"
                placeholder="example@email.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900 outline-none focus:border-slate-900 focus-visible:ring-4 focus-visible:ring-sky-200"
              />
            </div>

            <div>
              <label htmlFor="member-password" className="mb-1 block text-base font-extrabold text-slate-800">
                パスワード{emailTab === 'register' ? '（8文字以上）' : ''}
              </label>
              <input
                id="member-password"
                type="password"
                required
                minLength={emailTab === 'register' ? 8 : 1}
                autoComplete={emailTab === 'login' ? 'current-password' : 'new-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900 outline-none focus:border-slate-900 focus-visible:ring-4 focus-visible:ring-sky-200"
              />
            </div>

            <Btn type="submit" senior disabled={busy} className="w-full">
              {busy ? '確認中…' : emailTab === 'login' ? 'ログイン' : '登録してはじめる'}
            </Btn>

            {emailTab === 'login' && (
              <div className="pt-1 text-center">
                <Link
                  to="/forgot-password"
                  className="inline-flex min-h-11 items-center text-base font-extrabold text-sky-900 underline underline-offset-4 hover:text-sky-700"
                >
                  パスワードをお忘れですか？
                </Link>
              </div>
            )}
          </form>
        </GlassCard>

        {/* ダミーログイン（プルダウンでコンパクトに表示） */}
        {quickMembers.length > 0 && (
          <GlassCard className="space-y-3">
            <div className="flex items-center gap-2">
              <UserCheck className="h-5 w-5 text-sky-800" />
              <h2 className="text-lg font-black text-slate-900">お試しログイン（お名前を選択）</h2>
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <div className="relative flex-1">
                <label htmlFor="quick-member-select" className="sr-only">
                  お名前を選ぶ
                </label>
                <select
                  id="quick-member-select"
                  value={selectedMemberId}
                  onChange={(e) => setSelectedMemberId(e.target.value)}
                  className="min-h-14 w-full appearance-none rounded-2xl border-2 border-slate-300 bg-white py-3 pr-10 pl-4 text-lg font-bold text-slate-900 outline-none focus:border-slate-900 focus-visible:ring-4 focus-visible:ring-sky-200"
                >
                  {quickMembers.map((m) => (
                    <option key={m.id} value={m.id}>
                      {adminMemberDisplayName(m.name, m.nickname)}
                    </option>
                  ))}
                </select>
                <ChevronDown className="pointer-events-none absolute top-1/2 right-3 h-5 w-5 -translate-y-1/2 text-slate-700" />
              </div>
              <Btn
                type="button"
                variant="secondary"
                disabled={busy || !selectedMemberId}
                onClick={() => void onQuickLogin()}
                className="min-h-14 px-6 text-lg"
              >
                入る
              </Btn>
            </div>
            <p className="text-sm font-bold text-slate-600">全 {quickMembers.length} 名から選択できます</p>
          </GlassCard>
        )}

        {/* QRコード案内（コンパクト） */}
        <GlassCard>
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-900">
              <QrCode className="h-6 w-6" />
            </div>
            <p className="text-base font-bold leading-snug text-slate-800">
              ログイン後、会場のQRコードを読み取ると出席登録できます。
            </p>
          </div>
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
                autoCapitalize="none"
                autoCorrect="off"
                spellCheck={false}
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
                value={adminPassword}
                onChange={(e) => setAdminPassword(e.target.value)}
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
