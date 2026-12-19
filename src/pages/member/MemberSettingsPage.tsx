import { LogOut, RefreshCw, User } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { FontScale, Me } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { refreshPwaApp } from '../../lib/pwa';

export function MemberSettingsPage() {
  const { me, setMe, refresh, logout } = useAuth();
  const [name, setName] = useState(me?.name ?? '');
  const [nickname, setNickname] = useState(me?.nickname ?? '');
  const [fontScale, setFontScale] = useState<FontScale>(me?.fontScale ?? 'large');
  const [saved, setSaved] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (me) {
      setName(me.name);
      setNickname(me.nickname ?? '');
      setFontScale(me.fontScale);
    }
  }, [me]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaved(false);
    try {
      const updated = await api.patch<Me>('/me', { name: name.trim(), nickname, fontScale });
      setMe(updated);
      setSaved(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
        <User className="h-6 w-6" />
        マイページ・設定
      </h1>

      <ErrorBanner message={err} />

      <GlassCard className="space-y-2 text-center">
        <p className="text-sm font-extrabold text-slate-700">あなたの会員ID（機種変更のときに使います）</p>
        <p className="text-3xl font-black tracking-wider text-slate-900">{me?.memberCode}</p>
        <p className="text-base font-bold text-slate-800">{me?.name} さん</p>
      </GlassCard>

      <GlassCard>
        <form onSubmit={(e) => void onSave(e)} className="space-y-4">
          <div>
            <label htmlFor="m-name" className="mb-1.5 block text-base font-extrabold text-slate-800">
              お名前（ページ上部やログイン画面に表示されます）
            </label>
            <input
              id="m-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="m-nick" className="mb-1.5 block text-base font-extrabold text-slate-800">
              ニックネーム（仲間の画面に表示されます）
            </label>
            <input
              id="m-nick"
              value={nickname}
              onChange={(e) => setNickname(e.target.value)}
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900"
            />
          </div>

          <div>
            <p className="mb-2 text-base font-extrabold text-slate-800">文字の大きさ</p>
            <div className="grid grid-cols-3 gap-2">
              {(
                [
                  ['normal', '標準'],
                  ['large', '大きめ'],
                  ['xlarge', '特大'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setFontScale(k)}
                  className={`min-h-14 rounded-2xl border-2 font-black ${
                    fontScale === k ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <Btn type="submit" senior className="w-full">
            設定を保存する
          </Btn>

          {saved && <p className="text-center text-base font-black text-emerald-800">保存しました！</p>}
        </form>
      </GlassCard>

      <Btn
        variant="secondary"
        senior
        className="w-full"
        disabled={updating}
        onClick={() => {
          setUpdating(true);
          void refreshPwaApp();
        }}
      >
        <RefreshCw className={`h-5 w-5 ${updating ? 'animate-spin' : ''}`} />
        {updating ? '更新中…' : 'アプリを最新に更新する'}
      </Btn>

      <Btn variant="secondary" senior className="w-full" onClick={() => void logout()}>
        <LogOut className="h-5 w-5" />
        ログアウト
      </Btn>
    </div>
  );
}
