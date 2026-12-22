import { ArrowLeft, CheckCircle2, KeyRound } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Btn, ErrorBanner, GlassCard } from '../components/ui';
import { ApiClientError, api } from '../lib/api';

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get('token') ?? '';

  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    if (!token) {
      setErr('再設定リンクが無効です。もう一度メールを送信してください。');
      return;
    }
    if (password !== confirm) {
      setErr('確認用パスワードが一致しません');
      return;
    }
    setBusy(true);
    try {
      await api.post('/auth/email/reset-password', { token, password });
      setDone(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'パスワードの変更に失敗しました');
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
          <KeyRound className="h-6 w-6 text-sky-800" />
          <h1 className="text-2xl font-black text-slate-900">新しいパスワードの設定</h1>
        </div>

        <ErrorBanner message={err} />

        {done ? (
          <div className="space-y-4" aria-live="polite">
            <div className="flex items-start gap-2 rounded-2xl bg-emerald-50 p-4 text-emerald-950">
              <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0" />
              <p className="text-lg font-bold leading-relaxed">パスワードを変更しました。新しいパスワードでログインしてください。</p>
            </div>
            <Link to="/login" className="block">
              <Btn senior className="w-full">
                ログイン画面へ
              </Btn>
            </Link>
          </div>
        ) : (
          <form onSubmit={(e) => void onSubmit(e)} className="space-y-4">
            {!token && (
              <p className="rounded-2xl bg-amber-50 p-3 text-base font-bold text-amber-950">
                リンクの情報が確認できませんでした。ログイン画面の「パスワードをお忘れですか？」からやり直してください。
              </p>
            )}
            <div>
              <label htmlFor="rp-pass" className="mb-1.5 block text-base font-extrabold text-slate-800">
                新しいパスワード（8文字以上）
              </label>
              <input
                id="rp-pass"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900 outline-none focus:border-slate-900 focus-visible:ring-4 focus-visible:ring-sky-200"
              />
            </div>
            <div>
              <label htmlFor="rp-confirm" className="mb-1.5 block text-base font-extrabold text-slate-800">
                新しいパスワード（確認）
              </label>
              <input
                id="rp-confirm"
                type="password"
                required
                minLength={8}
                autoComplete="new-password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900 outline-none focus:border-slate-900 focus-visible:ring-4 focus-visible:ring-sky-200"
              />
            </div>
            <Btn type="submit" senior disabled={busy || !token} className="w-full">
              {busy ? '変更中…' : 'パスワードを変更する'}
            </Btn>
          </form>
        )}
      </GlassCard>
    </div>
  );
}
