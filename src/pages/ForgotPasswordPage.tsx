import { ArrowLeft, CheckCircle2, Mail } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { Btn, ErrorBanner, GlassCard } from '../components/ui';
import { ApiClientError, api } from '../lib/api';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [doneMsg, setDoneMsg] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setBusy(true);
    try {
      const res = await api.post<{ ok: boolean; message: string }>('/auth/email/forgot-password', { email });
      setDoneMsg(res.message);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '送信に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-dvh max-w-lg flex-col justify-center px-4 py-8">
      <div className="mb-5">
        <Link to="/login" className="inline-flex min-h-11 items-center gap-1.5 text-base font-extrabold text-slate-800">
          <ArrowLeft className="h-5 w-5" />
          ログイン画面に戻る
        </Link>
      </div>

      <GlassCard className="space-y-4">
        <div className="flex items-center gap-2">
          <Mail className="h-6 w-6 text-sky-800" />
          <h1 className="text-2xl font-black text-slate-900">パスワード再設定</h1>
        </div>

        <ErrorBanner message={err} />

        {doneMsg ? (
          <div className="space-y-4" aria-live="polite">
            <div className="flex items-start gap-2 rounded-2xl bg-emerald-50 p-4 text-emerald-950">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" />
              <p className="text-lg font-bold leading-relaxed">{doneMsg}</p>
            </div>
            <p className="text-base font-bold text-slate-700">
              メールが届かない場合は、迷惑メールフォルダもご確認ください。
            </p>
            <Link to="/login" className="block">
              <Btn senior className="w-full">
                ログイン画面へ
              </Btn>
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
            <p className="text-base font-bold leading-relaxed text-slate-800">
              登録したメールアドレスに、新しいパスワードを設定するリンクをお送りします。
            </p>
            <div>
              <label htmlFor="fp-email" className="mb-1.5 block text-base font-extrabold text-slate-800">
                メールアドレス
              </label>
              <input
                id="fp-email"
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
            <Btn type="submit" senior disabled={busy} className="w-full">
              {busy ? '送信中…' : '再設定メールを送る'}
            </Btn>
          </form>
        )}
      </GlassCard>
    </div>
  );
}
