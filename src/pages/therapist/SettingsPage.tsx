import { CheckCircle2, Fingerprint, LogOut, Receipt, RefreshCw, Settings, Trash2, User } from 'lucide-react';
import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { DEFAULT_APP_SETTINGS, formatYen } from '../../../shared/constants';
import type { AppSettings } from '../../../shared/types';
import { OtsukaSeal } from '../../components/OtsukaSeal';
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

  // 料金・領収書設定
  const [hourlyRate, setHourlyRate] = useState<string>(String(DEFAULT_APP_SETTINGS.personalHourlyRate));
  const [postalCode, setPostalCode] = useState<string>(DEFAULT_APP_SETTINGS.issuerPostalCode);
  const [address, setAddress] = useState<string>(DEFAULT_APP_SETTINGS.issuerAddress);
  const [issuerName, setIssuerName] = useState<string>(DEFAULT_APP_SETTINGS.issuerName);
  const [savingSettings, setSavingSettings] = useState(false);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [pks, appSettings] = await Promise.all([
        api.get<PasskeyItem[]>('/auth/passkeys').catch(() => [] as PasskeyItem[]),
        api.get<AppSettings>('/settings').catch(() => null),
      ]);
      setPasskeys(pks);
      if (appSettings) {
        setHourlyRate(String(appSettings.personalHourlyRate));
        setPostalCode(appSettings.issuerPostalCode);
        setAddress(appSettings.issuerAddress);
        setIssuerName(appSettings.issuerName);
      }
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '設定の読み込みに失敗しました');
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  async function onSaveSettings(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSettingsSaved(false);
    setSavingSettings(true);
    try {
      const rateNum = Math.max(0, Math.round(Number(hourlyRate) || 0));
      const updated = await api.patch<AppSettings>('/settings', {
        personalHourlyRate: rateNum,
        issuerPostalCode: postalCode.trim(),
        issuerAddress: address.trim(),
        issuerName: issuerName.trim(),
      });
      setHourlyRate(String(updated.personalHourlyRate));
      setPostalCode(updated.issuerPostalCode);
      setAddress(updated.issuerAddress);
      setIssuerName(updated.issuerName);
      setSettingsSaved(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '設定の保存に失敗しました');
    } finally {
      setSavingSettings(false);
    }
  }

  async function onAddPasskey() {
    setErr(null);
    setPkMsg(null);
    setBusyPk(true);
    try {
      await registerPasskey();
      setPkMsg('この端末の Passkey を登録しました。次回から生体認証でログインできます。');
      await loadData();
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
      await loadData();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '削除に失敗しました');
    }
  }

  const parsedRate = Math.max(0, Math.round(Number(hourlyRate) || 0));

  return (
    <div className="space-y-5">
      <PageHeader
        title="管理者設定"
        subtitle="パーソナル時間単価・領収書発行元・生体認証（Passkey）"
      />

      <ErrorBanner message={err} />

      {/* パーソナル時間単価・領収書設定 */}
      <GlassCard>
        <form onSubmit={(e) => void onSaveSettings(e)} className="space-y-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
              <Receipt className="h-5 w-5 text-orange-700" />
              パーソナル時間単価・領収書設定
            </h2>
            <p className="text-sm font-bold text-slate-700">
              パーソナルトレーニング作成時の料金自動計算と、顧客へ発行するA4領収書に反映されます。
            </p>
          </div>

          <div className="rounded-2xl border border-orange-200 bg-orange-50/70 p-4 space-y-2">
            <label htmlFor="st-hourly-rate" className="block text-base font-black text-slate-900">
              パーソナルトレーニング 時間単価（1時間あたり・税込）
            </label>
            <div className="flex items-center gap-2">
              <input
                id="st-hourly-rate"
                type="number"
                inputMode="numeric"
                min={0}
                max={500000}
                step={100}
                required
                value={hourlyRate}
                onChange={(e) => {
                  setHourlyRate(e.target.value);
                  setSettingsSaved(false);
                }}
                className="w-48 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-xl font-black text-slate-900"
              />
              <span className="text-base font-extrabold text-slate-800">円 / 時間</span>
            </div>
            <p className="text-sm font-bold text-slate-700">
              目安：60分 {formatYen(parsedRate)} ／ 90分 {formatYen(Math.round(parsedRate * 1.5))} ／ 30分 {formatYen(Math.round(parsedRate * 0.5))}
            </p>
          </div>

          <div className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-4">
            <p className="text-base font-black text-slate-900">領収書の発行元情報・電子印鑑</p>
            <div className="grid gap-3 sm:grid-cols-3">
              <div>
                <label htmlFor="st-postal" className="mb-1 block text-sm font-extrabold text-slate-800">
                  郵便番号
                </label>
                <input
                  id="st-postal"
                  required
                  value={postalCode}
                  onChange={(e) => {
                    setPostalCode(e.target.value);
                    setSettingsSaved(false);
                  }}
                  placeholder="790-0931"
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
                />
              </div>
              <div className="sm:col-span-2">
                <label htmlFor="st-issuer-name" className="mb-1 block text-sm font-extrabold text-slate-800">
                  発行者名
                </label>
                <input
                  id="st-issuer-name"
                  required
                  value={issuerName}
                  onChange={(e) => {
                    setIssuerName(e.target.value);
                    setSettingsSaved(false);
                  }}
                  placeholder="大塚和宏"
                  className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
                />
              </div>
            </div>

            <div>
              <label htmlFor="st-address" className="mb-1 block text-sm font-extrabold text-slate-800">
                住所
              </label>
              <input
                id="st-address"
                required
                value={address}
                onChange={(e) => {
                  setAddress(e.target.value);
                  setSettingsSaved(false);
                }}
                placeholder="愛媛県松山市西石井1-9-27 グランジュール505号"
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3">
              <div className="text-sm font-bold text-slate-800">
                <p className="text-xs font-extrabold text-slate-600">領収書 印影プレビュー</p>
                <p className="mt-0.5">〒{postalCode}</p>
                <p>{address}</p>
                <p className="text-base font-black text-slate-900">{issuerName}</p>
              </div>
              <OtsukaSeal name={issuerName} size={60} />
            </div>
          </div>

          <Btn type="submit" disabled={savingSettings} className="w-full sm:w-auto">
            {savingSettings ? '保存中…' : '料金・領収書設定を保存する'}
          </Btn>

          {settingsSaved && (
            <p className="flex items-center gap-1.5 rounded-2xl bg-emerald-100 px-4 py-3 text-sm font-black text-emerald-950">
              <CheckCircle2 className="h-5 w-5" />
              料金・領収書設定を保存しました！
            </p>
          )}
        </form>
      </GlassCard>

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
