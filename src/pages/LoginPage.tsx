import { QrCode, ShieldCheck, Smartphone } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import type { Me } from '../../shared/types';
import { Btn, ErrorBanner, GlassCard } from '../components/ui';
import { ApiClientError, api } from '../lib/api';
import { useAuth } from '../lib/authContext';

export function LoginPage() {
  const { savedMemberCode, setMe } = useAuth();
  const nav = useNavigate();

  const [tab, setTab] = useState<'member' | 'therapist'>('member');
  const [memberCode, setMemberCode] = useState(savedMemberCode ?? '');
  const [birthDate, setBirthDate] = useState('');
  const [loginId, setLoginId] = useState('');
  const [password, setPassword] = useState('');
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onTherapistSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const me = await api.post<Me>('/auth/login', { loginId, password });
      setMe(me);
      nav('/t', { replace: true });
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
      const me = await api.post<Me>('/auth/relink', { memberCode, birthDate });
      setMe(me);
      nav('/m', { replace: true });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '会員IDまたは生年月日が一致しません');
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
        <h1 className="text-3xl font-black tracking-tight text-slate-900">WellnessLink</h1>
        <p className="mt-1 text-base font-bold text-slate-700">からだ・つながる・毎日の健康体操</p>
      </div>

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/70 p-1.5 backdrop-blur">
        <button
          type="button"
          onClick={() => {
            setTab('member');
            setErr(null);
          }}
          className={`min-h-12 rounded-xl text-base font-extrabold transition ${
            tab === 'member' ? 'bg-slate-900 text-white' : 'text-slate-800'
          }`}
        >
          参加者の方
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('therapist');
            setErr(null);
          }}
          className={`min-h-12 rounded-xl text-base font-extrabold transition ${
            tab === 'therapist' ? 'bg-slate-900 text-white' : 'text-slate-800'
          }`}
        >
          セラピスト
        </button>
      </div>

      <ErrorBanner message={err} />

      {tab === 'member' ? (
        <div className="space-y-4">
          <GlassCard className="space-y-3">
            <div className="flex items-start gap-3">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-sky-100 text-sky-900">
                <QrCode className="h-7 w-7" />
              </div>
              <div>
                <h2 className="text-lg font-black text-slate-900">QRコードから入る</h2>
                <p className="mt-1 text-base font-bold leading-relaxed text-slate-800">
                  会場に貼ってあるQRコード、または先生からお渡しした招待QRコードをスマホのカメラで読み取ってください。
                </p>
                <p className="mt-1 text-sm font-bold text-slate-700">
                  一度読み取ると、次回からは自動で入れます。
                </p>
              </div>
            </div>
          </GlassCard>

          <GlassCard>
            <form onSubmit={(e) => void onRelinkSubmit(e)} className="space-y-4">
              <div className="flex items-center gap-2">
                <Smartphone className="h-5 w-5 text-slate-800" />
                <h2 className="text-lg font-black text-slate-900">会員IDで入る（機種変更など）</h2>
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
              <div>
                <label htmlFor="birthDate" className="mb-1.5 block text-base font-extrabold text-slate-800">
                  生年月日
                </label>
                <input
                  id="birthDate"
                  type="date"
                  required
                  value={birthDate}
                  onChange={(e) => setBirthDate(e.target.value)}
                  className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3.5 text-lg font-bold text-slate-900 outline-none focus:border-slate-900"
                />
              </div>
              <Btn type="submit" senior disabled={busy} className="w-full">
                {busy ? '確認中…' : 'このスマホと連携して入る'}
              </Btn>
              <p className="text-sm font-bold text-slate-700">
                デモ用ID: <code className="rounded bg-slate-100 px-1.5 py-0.5">WL-0001</code> / 生年月日{' '}
                <code className="rounded bg-slate-100 px-1.5 py-0.5">1954-04-12</code>
              </p>
            </form>
          </GlassCard>
        </div>
      ) : (
        <GlassCard>
          <form onSubmit={(e) => void onTherapistSubmit(e)} className="space-y-4">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-slate-800" />
              <h2 className="text-lg font-black text-slate-900">セラピスト ログイン</h2>
            </div>
            <div>
              <label htmlFor="loginId" className="mb-1.5 block text-sm font-extrabold text-slate-800">
                ログインID
              </label>
              <input
                id="loginId"
                type="text"
                required
                value={loginId}
                onChange={(e) => setLoginId(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-900 outline-none focus:border-slate-900"
              />
            </div>
            <div>
              <label htmlFor="password" className="mb-1.5 block text-sm font-extrabold text-slate-800">
                パスワード
              </label>
              <input
                id="password"
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-semibold text-slate-900 outline-none focus:border-slate-900"
              />
            </div>
            <Btn type="submit" disabled={busy} className="w-full">
              {busy ? 'ログイン中…' : 'ログイン'}
            </Btn>
            <div className="rounded-2xl bg-slate-100/90 p-3 text-sm font-bold text-slate-800">
              <p>デモ用アカウント: ID `therapist` / PW `demo1234`</p>
              <button
                type="button"
                onClick={() => {
                  setLoginId('therapist');
                  setPassword('demo1234');
                }}
                className="mt-1.5 text-sm font-extrabold text-sky-800 underline"
              >
                デモ情報を入力する
              </button>
            </div>
          </form>
        </GlassCard>
      )}
    </div>
  );
}
