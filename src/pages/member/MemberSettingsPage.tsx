import { CheckCircle2, ClipboardList, Download, Eye, LogOut, Mail, Receipt, User } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { formatYen } from '../../../shared/constants';
import type { AuthProvidersStatus, FontScale, Me, MemberSelfKarte, ReceiptData } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { useAuth } from '../../lib/authContext';
import { formatDateJst, formatTimeJst, memberDisplayName } from '../../lib/format';
import { downloadReceiptPdf } from '../../lib/receiptPdf';

const PAIN_AREA_OPTIONS = ['首', '肩', '背中', '腰', '股関節', '膝', '足首・足裏', '特になし'] as const;
const HISTORY_OPTIONS = ['高血圧', '糖尿病', '骨粗鬆症', '心疾患', '腰痛・ヘルニア', '変形性膝関節症', 'めまい', '特になし'] as const;

export function MemberSettingsPage() {
  const { me, setMe, refresh, logout } = useAuth();
  const [name, setName] = useState(me?.name ?? '');
  const [nickname, setNickname] = useState(me?.nickname ?? '');
  const [email, setEmail] = useState(me?.email ?? '');
  const [fontScale, setFontScale] = useState<FontScale>(me?.fontScale ?? 'normal');
  const [notifyEmail, setNotifyEmail] = useState(me?.notifyEmail ?? true);
  const [notifyLine, setNotifyLine] = useState(me?.notifyLine ?? true);
  const [providers, setProviders] = useState<AuthProvidersStatus | null>(null);
  const [receipts, setReceipts] = useState<ReceiptData[]>([]);
  const [pdfBusyId, setPdfBusyId] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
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
    api
      .get<AuthProvidersStatus>('/auth/providers')
      .then(setProviders)
      .catch(() => {});
    api
      .get<ReceiptData[]>('/receipts')
      .then(setReceipts)
      .catch(() => {});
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

  async function onDownloadReceipt(eventId: string) {
    setPdfBusyId(eventId);
    setErr(null);
    try {
      const issued = await api.get<ReceiptData>(`/receipts/${encodeURIComponent(eventId)}`);
      await downloadReceiptPdf(issued);
      const latest = await api.get<ReceiptData[]>('/receipts').catch(() => receipts);
      setReceipts(latest);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '領収書PDFの作成に失敗しました');
    } finally {
      setPdfBusyId(null);
    }
  }

  useEffect(() => {
    if (me) {
      setName(me.name);
      setNickname(me.nickname ?? '');
      setEmail(me.email ?? '');
      setFontScale(me.fontScale);
      setNotifyEmail(me.notifyEmail);
      setNotifyLine(me.notifyLine);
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
        notifyEmail,
        notifyLine,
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
          <p className="text-sm font-extrabold text-slate-700">ニックネーム</p>
          <p className="text-3xl font-black tracking-tight text-slate-900">
            {memberDisplayName(me?.name, me?.nickname)} さん
          </p>
        </div>
        <div className="grid gap-2 border-t border-slate-200/80 pt-3 text-base font-bold text-slate-800">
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
            <span className="text-slate-700">LINE 連携</span>
            <span className={me?.authProviders.includes('line') ? 'font-black text-emerald-800' : 'text-slate-600'}>
              {me?.authProviders.includes('line') ? '連携済み' : '未連携'}
            </span>
          </div>
          <div className="flex items-center justify-between gap-2">
            <span className="text-slate-700">Google 連携</span>
            <span className={me?.authProviders.includes('google') ? 'font-black text-emerald-800' : 'text-slate-600'}>
              {me?.authProviders.includes('google') ? '連携済み' : '未連携'}
            </span>
          </div>
          {providers?.lineOfficialUrl && (
            <div className="pt-2">
              <a
                href={providers.lineOfficialUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex min-h-12 w-full items-center justify-center rounded-2xl bg-[#06C755] px-4 text-base font-extrabold text-white"
              >
                公式LINEを友だち追加する
              </a>
            </div>
          )}
        </div>
      </GlassCard>

      {/* 領収書の発行・ダウンロード */}
      <GlassCard className="space-y-4">
        <div className="space-y-1">
          <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
            <Receipt className="h-6 w-6 text-orange-700" />
            領収書（A4 PDFダウンロード）
          </h2>
          <p className="text-base font-bold text-slate-700">
            ご参加いただいた体操教室・パーソナルトレーニングの領収書をPDFで保存できます。
          </p>
        </div>

        {receipts.length === 0 ? (
          <p className="rounded-2xl bg-white/80 p-4 text-base font-bold text-slate-700">
            現在ダウンロード可能な領収書はまだありません。
          </p>
        ) : (
          <ul className="space-y-3">
            {receipts.map((r) => (
              <li
                key={r.eventId}
                className="space-y-2.5 rounded-2xl border border-slate-200 bg-white/95 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    className={`rounded-full px-3 py-0.5 text-sm font-black ${
                      r.eventType === 'personal' ? 'bg-violet-100 text-violet-950' : 'bg-sky-100 text-sky-950'
                    }`}
                  >
                    {r.eventType === 'personal' ? 'パーソナル' : '体操教室'}
                  </span>
                  <span className="text-xl font-black text-slate-900">{formatYen(r.amount)}</span>
                </div>

                <div>
                  <p className="text-lg font-black text-slate-900">{r.eventTitle}</p>
                  <p className="text-sm font-bold text-slate-700">
                    {formatDateJst(r.eventStartAt)} {formatTimeJst(r.eventStartAt)}〜{formatTimeJst(r.eventEndAt)}
                  </p>
                </div>

                {r.canDownload ? (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Btn
                      senior
                      disabled={pdfBusyId === r.eventId}
                      onClick={() => void onDownloadReceipt(r.eventId)}
                      className="flex-1"
                    >
                      <Download className="h-5 w-5" />
                      {pdfBusyId === r.eventId ? '作成中…' : 'PDFをダウンロード'}
                    </Btn>
                    <Link
                      to={`/print/receipts/${r.eventId}`}
                      className="inline-flex min-h-14 items-center justify-center gap-1.5 rounded-2xl border border-slate-300 bg-white px-4 text-base font-extrabold text-slate-900 hover:bg-slate-50"
                    >
                      <Eye className="h-5 w-5 text-slate-700" />
                      見る
                    </Link>
                  </div>
                ) : (
                  <p className="rounded-xl bg-slate-100 px-3 py-2 text-sm font-bold text-slate-700">
                    ※当日の出席確認後に領収書PDFをダウンロードできます。
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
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
                      ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
                      : 'border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          <div className="space-y-2 rounded-2xl border border-slate-200 bg-white/70 p-3">
            <p className="text-base font-extrabold text-slate-800">お知らせ・予約確認の受け取り</p>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base font-bold text-slate-900">
              <input
                type="checkbox"
                checked={notifyEmail}
                onChange={(e) => setNotifyEmail(e.target.checked)}
                className="h-6 w-6 accent-slate-900"
              />
              メールで受け取る
            </label>
            <label className="flex min-h-12 cursor-pointer items-center gap-3 text-base font-bold text-slate-900">
              <input
                type="checkbox"
                checked={notifyLine}
                onChange={(e) => setNotifyLine(e.target.checked)}
                className="h-6 w-6 accent-slate-900"
              />
              公式LINEで受け取る
            </label>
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
            <div className="min-w-0 overflow-hidden">
              <label htmlFor="k-birth" className="mb-1 block text-base font-extrabold text-slate-800">
                生年月日
              </label>
              <input
                id="k-birth"
                type="date"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="box-border block w-full min-w-0 max-w-full appearance-none rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
              />
            </div>
            <div className="min-w-0">
              <label htmlFor="k-gender" className="mb-1 block text-base font-extrabold text-slate-800">
                性別
              </label>
              <select
                id="k-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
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
                        ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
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
                        ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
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

      <Btn variant="secondary" senior className="w-full" onClick={() => void logout()}>
        <LogOut className="h-5 w-5" />
        ログアウト
      </Btn>
    </div>
  );
}
