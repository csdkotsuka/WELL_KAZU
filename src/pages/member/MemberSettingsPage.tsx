import { CheckCircle2, ClipboardList, LogOut, Mail, RefreshCw, User } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { FontScale, Me, MemberSelfKarte } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { refreshPwaApp } from '../../lib/pwa';

const PAIN_AREA_OPTIONS = ['首', '肩', '背中', '腰', '股関節', '膝', '足首・足裏', '特になし'] as const;
const HISTORY_OPTIONS = ['高血圧', '糖尿病', '骨粗鬆症', '心疾患', '腰痛・ヘルニア', '変形性膝関節症', 'めまい', '特になし'] as const;

export function MemberSettingsPage() {
  const { me, setMe, refresh, logout } = useAuth();
  const [name, setName] = useState(me?.name ?? '');
  const [nickname, setNickname] = useState(me?.nickname ?? '');
  const [email, setEmail] = useState(me?.email ?? '');
  const [fontScale, setFontScale] = useState<FontScale>(me?.fontScale ?? 'large');
  const [saved, setSaved] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  // マイカルテ（問診情報）
  const [birthDate, setBirthDate] = useState('');
  const [gender, setGender] = useState('');
  const [phone, setPhone] = useState('');
  const [emergencyContact, setEmergencyContact] = useState('');
  const [medicalHistory, setMedicalHistory] = useState<string[]>([]);
  const [painAreas, setPainAreas] = useState<string[]>([]);
  const [symptoms, setSymptoms] = useState('');
  const [bpSystolic, setBpSystolic] = useState('');
  const [bpDiastolic, setBpDiastolic] = useState('');
  const [fallHistory, setFallHistory] = useState('');
  const [karteSaving, setKarteSaving] = useState(false);
  const [karteSaved, setKarteSaved] = useState(false);

  useEffect(() => {
    void refresh();
    void api
      .get<MemberSelfKarte>('/me/karte')
      .then((k) => {
        setBirthDate(k.birthDate ?? '');
        setGender(k.gender ?? '');
        setPhone(k.phone ?? '');
        setEmergencyContact(k.emergencyContact ?? '');
        setMedicalHistory(k.medicalHistory);
        setPainAreas(k.painAreas);
        setSymptoms(k.symptoms ?? '');
        setBpSystolic(k.bpSystolic !== null ? String(k.bpSystolic) : '');
        setBpDiastolic(k.bpDiastolic !== null ? String(k.bpDiastolic) : '');
        setFallHistory(k.fallHistory !== null ? String(k.fallHistory) : '');
      })
      .catch(() => {
        // 初回未登録時は空フォームのまま表示
      });
  }, [refresh]);

  useEffect(() => {
    if (me) {
      setName(me.name);
      setNickname(me.nickname ?? '');
      setEmail(me.email ?? '');
      setFontScale(me.fontScale);
    }
  }, [me]);

  async function onSave(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaved(false);
    try {
      const updated = await api.patch<Me>('/me', {
        name: name.trim(),
        nickname,
        email: email.trim(),
        fontScale,
      });
      setMe(updated);
      setSaved(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    }
  }

  function toggleChip(list: string[], value: string, setter: (next: string[]) => void) {
    if (value === '特になし') {
      setter(list.includes('特になし') ? [] : ['特になし']);
      return;
    }
    const withoutNone = list.filter((x) => x !== '特になし');
    setter(withoutNone.includes(value) ? withoutNone.filter((x) => x !== value) : [...withoutNone, value]);
  }

  async function onSaveKarte(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setKarteSaved(false);
    setKarteSaving(true);
    try {
      const sys = bpSystolic.trim() === '' ? null : Number(bpSystolic);
      const dia = bpDiastolic.trim() === '' ? null : Number(bpDiastolic);
      const falls = fallHistory.trim() === '' ? null : Number(fallHistory);
      await api.put<MemberSelfKarte>('/me/karte', {
        birthDate: birthDate || null,
        gender: gender.trim() || null,
        phone: phone.trim() || null,
        emergencyContact: emergencyContact.trim() || null,
        medicalHistory,
        painAreas,
        symptoms: symptoms.trim() || null,
        bpSystolic: sys !== null && Number.isFinite(sys) ? Math.round(sys) : null,
        bpDiastolic: dia !== null && Number.isFinite(dia) ? Math.round(dia) : null,
        fallHistory: falls !== null && Number.isFinite(falls) ? Math.round(falls) : null,
      });
      setKarteSaved(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'カルテの保存に失敗しました');
    } finally {
      setKarteSaving(false);
    }
  }

  return (
    <div className="space-y-5">
      <h1 className="flex items-center gap-2 text-2xl font-black text-slate-900">
        <User className="h-6 w-6" />
        マイページ
      </h1>

      <ErrorBanner message={err} />

      {/* 登録状況サマリー */}
      <GlassCard className="space-y-3">
        <div className="text-center">
          <p className="text-sm font-extrabold text-slate-700">あなたの会員ID（機種変更のときに使います）</p>
          <p className="text-3xl font-black tracking-wider text-slate-900">{me?.memberCode}</p>
          <p className="text-base font-bold text-slate-800">{me?.name} さん</p>
        </div>
        <div className="grid gap-2 border-t border-slate-200/80 pt-3 text-sm font-bold text-slate-800">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-slate-700">
              <Mail className="h-4 w-4" />
              メールアドレス
            </span>
            <span className={me?.email ? 'font-black text-emerald-800' : 'text-slate-600'}>
              {me?.email ? '登録済み' : '未登録'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700">ニックネーム（仲間表示）</span>
            <span className="font-black text-slate-900">{me?.nickname || '未設定'}</span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700">LINE 予約通知</span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-extrabold text-slate-700">
              準備中
            </span>
          </div>
        </div>
      </GlassCard>

      {/* 基本設定フォーム */}
      <GlassCard>
        <form onSubmit={(e) => void onSave(e)} className="space-y-4">
          <h2 className="text-xl font-black text-slate-900">基本情報・表示設定</h2>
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
              placeholder="例：はなこ"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-lg font-bold text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="m-email" className="mb-1.5 block text-base font-extrabold text-slate-800">
              メールアドレス（予約通知用・任意）
            </label>
            <input
              id="m-email"
              type="email"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="example@email.com"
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
                  className={`min-h-14 rounded-2xl border-2 font-black transition ${
                    fontScale === k
                      ? 'border-sky-600 bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-xs'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <Btn type="submit" senior className="w-full">
            基本設定を保存する
          </Btn>

          {saved && (
            <p className="flex items-center justify-center gap-1.5 text-base font-black text-emerald-800">
              <CheckCircle2 className="h-5 w-5" />
              保存しました！
            </p>
          )}
        </form>
      </GlassCard>

      {/* マイカルテ（問診情報）記入・変更 */}
      <GlassCard>
        <form onSubmit={(e) => void onSaveKarte(e)} className="space-y-4">
          <div className="space-y-1">
            <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
              <ClipboardList className="h-6 w-6 text-sky-700" />
              マイカルテ（お体の情報）
            </h2>
            <p className="text-sm font-bold text-slate-600">
              ご記入いただいた内容は、安全に体操をご案内するために先生だけが確認します（他の参加者には公開されません）。
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="k-birth" className="mb-1 block text-base font-extrabold text-slate-800">
                生年月日
              </label>
              <input
                id="k-birth"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="k-gender" className="mb-1 block text-base font-extrabold text-slate-800">
                性別
              </label>
              <select
                id="k-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
              >
                <option value="">未選択</option>
                <option value="女性">女性</option>
                <option value="男性">男性</option>
                <option value="その他">その他</option>
              </select>
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="k-phone" className="mb-1 block text-base font-extrabold text-slate-800">
                電話番号（任意）
              </label>
              <input
                id="k-phone"
                type="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="090-1234-5678"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="k-emergency" className="mb-1 block text-base font-extrabold text-slate-800">
                緊急連絡先（任意）
              </label>
              <input
                id="k-emergency"
                value={emergencyContact}
                onChange={(e) => setEmergencyContact(e.target.value)}
                placeholder="ご家族のお名前・番号など"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
          </div>

          <div>
            <p className="mb-2 text-base font-extrabold text-slate-800">痛み・気になる部位（複数選択可）</p>
            <div className="flex flex-wrap gap-2">
              {PAIN_AREA_OPTIONS.map((area) => {
                const active = painAreas.includes(area);
                return (
                  <button
                    key={area}
                    type="button"
                    onClick={() => toggleChip(painAreas, area, setPainAreas)}
                    className={`min-h-11 rounded-full border-2 px-4 py-1.5 text-sm font-extrabold transition ${
                      active
                        ? 'border-sky-600 bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-xs'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  >
                    {area}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="mb-2 text-base font-extrabold text-slate-800">既往歴・持病（複数選択可）</p>
            <div className="flex flex-wrap gap-2">
              {HISTORY_OPTIONS.map((h) => {
                const active = medicalHistory.includes(h);
                return (
                  <button
                    key={h}
                    type="button"
                    onClick={() => toggleChip(medicalHistory, h, setMedicalHistory)}
                    className={`min-h-11 rounded-full border-2 px-4 py-1.5 text-sm font-extrabold transition ${
                      active
                        ? 'border-sky-600 bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-xs'
                        : 'border-slate-300 bg-white text-slate-900'
                    }`}
                  >
                    {h}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label htmlFor="k-sys" className="mb-1 block text-xs font-extrabold text-slate-800">
                血圧（上）
              </label>
              <input
                id="k-sys"
                type="number"
                inputMode="numeric"
                value={bpSystolic}
                onChange={(e) => setBpSystolic(e.target.value)}
                placeholder="125"
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="k-dia" className="mb-1 block text-xs font-extrabold text-slate-800">
                血圧（下）
              </label>
              <input
                id="k-dia"
                type="number"
                inputMode="numeric"
                value={bpDiastolic}
                onChange={(e) => setBpDiastolic(e.target.value)}
                placeholder="80"
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="k-fall" className="mb-1 block text-xs font-extrabold text-slate-800">
                1年の転倒回数
              </label>
              <input
                id="k-fall"
                type="number"
                inputMode="numeric"
                min={0}
                value={fallHistory}
                onChange={(e) => setFallHistory(e.target.value)}
                placeholder="0"
                className="w-full rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
          </div>

          <div>
            <label htmlFor="k-symptoms" className="mb-1 block text-base font-extrabold text-slate-800">
              症状・先生に伝えたいこと（任意）
            </label>
            <textarea
              id="k-symptoms"
              rows={3}
              value={symptoms}
              onChange={(e) => setSymptoms(e.target.value)}
              placeholder="例：階段を下りるときに右ひざが痛む、朝起きると腰がこわばる など"
              className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
            />
          </div>

          <Btn type="submit" senior disabled={karteSaving} className="w-full">
            {karteSaving ? '保存中…' : 'カルテを保存する'}
          </Btn>

          {karteSaved && (
            <p className="flex items-center justify-center gap-1.5 text-base font-black text-emerald-800">
              <CheckCircle2 className="h-5 w-5" />
              カルテを保存しました！
            </p>
          )}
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
