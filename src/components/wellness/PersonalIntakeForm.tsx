import { CheckCircle2, FileText } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import type { PersonalIntakeData } from '../../../shared/types';
import { ApiClientError, api } from '../../lib/api';
import { formatDateTimeJst } from '../../lib/format';
import { Btn, ErrorBanner, GlassCard } from '../ui';

const CONCERN_OPTIONS = [
  '膝の痛み・違和感',
  '腰の痛み・重さ',
  '肩こり・首のハリ',
  '股関節の違和感',
  '姿勢・猫背',
  '体力低下・疲れやすさ',
  'ヒップアップ・引き締め',
  'その他',
] as const;

const TRIGGER_OPTIONS = [
  '立ち上がり',
  '歩き始め',
  '長く歩いた後',
  '階段（上り・下り）',
  'しゃがむ・正座',
  'じっとしてても痛い',
] as const;

const MOBILITY_OPTIONS = ['何も使わず歩ける', '杖・手すりを使うことがある', '長い距離は少し不安'] as const;
const EX_FREQ_OPTIONS = ['ほぼなし', '週1〜2回', '週3回以上'] as const;
const DAILY_OPTIONS = ['立ち仕事・よく動く', '座り仕事・家事中心', '日中あまり動かない'] as const;
const HISTORY_OPTIONS = ['特になし', '高血圧', '心臓・肺', '骨粗しょう症', '人工関節', '糖尿病'] as const;
const SYMPTOM_OPTIONS = ['なし', 'めまい・ふらつき', '手足のしびれ', '強いむくみ・腫れ'] as const;

const EMPTY: PersonalIntakeData = {
  name: '',
  nameKana: '',
  age: '',
  contact: '',
  emergencyContact: '',
  concerns: [],
  concernsOther: '',
  goal: '',
  painSide: '',
  painLocation: '',
  painSince: '',
  painTriggers: [],
  painLevel: null,
  mobility: '',
  exerciseFreq: '',
  exerciseContent: '',
  dailyActivity: '',
  currentHospital: '',
  currentHospitalDetail: '',
  doctorRestriction: '',
  doctorRestrictionDetail: '',
  medicalHistory: [],
  medicalHistoryOther: '',
  recentSymptoms: [],
  agreed: false,
  agreedAt: null,
};

function toggleList(list: string[], value: string, exclusive?: string): string[] {
  if (exclusive && value === exclusive) {
    return list.includes(exclusive) ? [] : [exclusive];
  }
  const filtered = exclusive ? list.filter((x) => x !== exclusive) : list;
  return filtered.includes(value) ? filtered.filter((x) => x !== value) : [...filtered, value];
}

export function PersonalIntakeForm() {
  const [form, setForm] = useState<PersonalIntakeData>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    api
      .get<PersonalIntakeData | null>('/me/personal-intake')
      .then((res) => {
        if (res) setForm(res);
      })
      .catch(() => undefined)
      .finally(() => setLoading(false));
  }, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setErr(null);
    setSaved(false);
    setSaving(true);
    try {
      const updated = await api.put<PersonalIntakeData>('/me/personal-intake', form);
      setForm(updated);
      setSaved(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setSaving(false);
    }
  }

  if (loading) return null;

  const chipCls = (active: boolean) =>
    `min-h-11 rounded-full border-2 px-3.5 py-1.5 text-sm font-extrabold transition ${
      active
        ? 'border-orange-600 bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-xs'
        : 'border-slate-300 bg-white text-slate-900'
    }`;

  return (
    <GlassCard className="space-y-5">
      <div>
        <h2 className="flex items-center gap-2 text-xl font-black text-slate-900">
          <FileText className="h-6 w-6 text-orange-700" />
          パーソナルレッスン 初回問診票
        </h2>
        <p className="mt-1 text-sm font-bold text-slate-600">担当：理学療法士 大塚 和宏</p>
      </div>

      <ErrorBanner message={err} />

      <form onSubmit={(e) => void onSubmit(e)} className="space-y-5">
        {/* ① 基本情報 */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-4">
          <h3 className="text-base font-black text-slate-900">① 基本情報</h3>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-extrabold text-slate-700">お名前</label>
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-slate-700">ふりがな</label>
              <input
                value={form.nameKana}
                onChange={(e) => setForm({ ...form, nameKana: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-slate-700">年齢</label>
              <input
                value={form.age}
                onChange={(e) => setForm({ ...form, age: e.target.value })}
                placeholder="例: 68"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-extrabold text-slate-700">ご連絡先（TEL / LINE等）</label>
              <input
                value={form.contact}
                onChange={(e) => setForm({ ...form, contact: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-slate-700">緊急連絡先（お名前・TEL）</label>
              <input
                value={form.emergencyContact}
                onChange={(e) => setForm({ ...form, emergencyContact: e.target.value })}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            </div>
          </div>
        </section>

        {/* ② 今日いちばん気になっていること・目標 */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-4">
          <h3 className="text-base font-black text-slate-900">② 今日いちばん気になっていること・目標</h3>
          <div className="flex flex-wrap gap-2">
            {CONCERN_OPTIONS.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setForm({ ...form, concerns: toggleList(form.concerns, c) })}
                className={chipCls(form.concerns.includes(c))}
              >
                {c}
              </button>
            ))}
          </div>
          {form.concerns.includes('その他') && (
            <input
              value={form.concernsOther}
              onChange={(e) => setForm({ ...form, concernsOther: e.target.value })}
              placeholder="その他の内容をご記入ください"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
            />
          )}
          <div>
            <label className="mb-1 block text-xs font-extrabold text-slate-700">できるようになりたいこと・目標</label>
            <textarea
              rows={2}
              value={form.goal}
              onChange={(e) => setForm({ ...form, goal: e.target.value })}
              placeholder="例：旅行で長く歩きたい／階段の昇り降りをラクにしたい"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
            />
          </div>
        </section>

        {/* ③ 痛みや違和感がある方へ */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-4">
          <h3 className="text-base font-black text-slate-900">③ 痛みや違和感がある方へ（なければ空欄でOK）</h3>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <p className="mb-1.5 text-xs font-extrabold text-slate-700">場所</p>
              <div className="flex flex-wrap gap-2">
                {(['右', '左', '両方'] as const).map((s) => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setForm({ ...form, painSide: form.painSide === s ? '' : s })}
                    className={chipCls(form.painSide === s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-extrabold text-slate-700">部位</label>
              <input
                value={form.painLocation}
                onChange={(e) => setForm({ ...form, painLocation: e.target.value })}
                placeholder="例：右ひざの内側"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-slate-700">いつ頃から</p>
            <div className="flex flex-wrap gap-2">
              {(['最近', '数ヶ月前', '1年以上前'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setForm({ ...form, painSince: form.painSince === s ? '' : s })}
                  className={chipCls(form.painSince === s)}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-slate-700">どんな時に痛む？</p>
            <div className="flex flex-wrap gap-2">
              {TRIGGER_OPTIONS.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setForm({ ...form, painTriggers: toggleList(form.painTriggers, t) })}
                  className={chipCls(form.painTriggers.includes(t))}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-slate-700">つらさの目安（0=なし 〜 10=我慢できない）</p>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => setForm({ ...form, painLevel: form.painLevel === n ? null : n })}
                  className={`h-11 w-11 rounded-xl text-base font-black ${
                    form.painLevel === n
                      ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white'
                      : 'border border-slate-300 bg-white text-slate-900'
                  }`}
                >
                  {n}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ④ 普段の歩き方・生活習慣 */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-4">
          <h3 className="text-base font-black text-slate-900">④ 普段の歩き方・生活習慣</h3>
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-slate-700">普段の移動</p>
            <div className="flex flex-wrap gap-2">
              {MOBILITY_OPTIONS.map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setForm({ ...form, mobility: form.mobility === m ? '' : m })}
                  className={chipCls(form.mobility === m)}
                >
                  {m}
                </button>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-slate-700">運動習慣</p>
            <div className="flex flex-wrap gap-2">
              {EX_FREQ_OPTIONS.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => setForm({ ...form, exerciseFreq: form.exerciseFreq === f ? '' : f })}
                  className={chipCls(form.exerciseFreq === f)}
                >
                  {f}
                </button>
              ))}
            </div>
            <input
              value={form.exerciseContent}
              onChange={(e) => setForm({ ...form, exerciseContent: e.target.value })}
              placeholder="運動の内容（例：散歩、体操教室など）"
              className="mt-2 w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
            />
          </div>
          <div>
            <p className="mb-1.5 text-xs font-extrabold text-slate-700">普段の過ごし方</p>
            <div className="flex flex-wrap gap-2">
              {DAILY_OPTIONS.map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setForm({ ...form, dailyActivity: form.dailyActivity === d ? '' : d })}
                  className={chipCls(form.dailyActivity === d)}
                >
                  {d}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ⑤ 安全のための健康チェック */}
        <section className="space-y-3 rounded-2xl border border-slate-200 bg-white/85 p-4">
          <h3 className="text-base font-black text-slate-900">⑤ 安全のための健康チェック</h3>
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-slate-700">現在の通院（病院・整骨院など）</p>
            <div className="flex gap-2">
              {(['なし', 'あり'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setForm({ ...form, currentHospital: v })}
                  className={chipCls(form.currentHospital === v)}
                >
                  {v}
                </button>
              ))}
            </div>
            {form.currentHospital === 'あり' && (
              <input
                value={form.currentHospitalDetail}
                onChange={(e) => setForm({ ...form, currentHospitalDetail: e.target.value })}
                placeholder="病名・部位"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-slate-700">医師からの運動制限</p>
            <div className="flex gap-2">
              {(['なし', 'あり'] as const).map((v) => (
                <button
                  key={v}
                  type="button"
                  onClick={() => setForm({ ...form, doctorRestriction: v })}
                  className={chipCls(form.doctorRestriction === v)}
                >
                  {v}
                </button>
              ))}
            </div>
            {form.doctorRestriction === 'あり' && (
              <input
                value={form.doctorRestrictionDetail}
                onChange={(e) => setForm({ ...form, doctorRestrictionDetail: e.target.value })}
                placeholder="制限の内容"
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
              />
            )}
          </div>
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-slate-700">これまでのご病気・手術・持病</p>
            <div className="flex flex-wrap gap-2">
              {HISTORY_OPTIONS.map((h) => (
                <button
                  key={h}
                  type="button"
                  onClick={() => setForm({ ...form, medicalHistory: toggleList(form.medicalHistory, h, '特になし') })}
                  className={chipCls(form.medicalHistory.includes(h))}
                >
                  {h}
                </button>
              ))}
            </div>
            <input
              value={form.medicalHistoryOther}
              onChange={(e) => setForm({ ...form, medicalHistoryOther: e.target.value })}
              placeholder="その他あればご記入ください"
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-base font-bold text-slate-900"
            />
          </div>
          <div className="space-y-2">
            <p className="text-xs font-extrabold text-slate-700">最近の気になる症状</p>
            <div className="flex flex-wrap gap-2">
              {SYMPTOM_OPTIONS.map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setForm({ ...form, recentSymptoms: toggleList(form.recentSymptoms, s, 'なし') })}
                  className={chipCls(form.recentSymptoms.includes(s))}
                >
                  {s}
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* ご確認・同意 */}
        <section className="space-y-3 rounded-2xl border border-orange-200 bg-orange-50/70 p-4">
          <h3 className="text-base font-black text-slate-900">【ご確認・同意のお願い】</h3>
          <p className="text-sm leading-relaxed font-bold text-slate-800">
            本日のレッスンは体調や痛みに合わせて無理のない範囲で行います。途中で痛み・めまい・気分不良などを感じた場合は、すぐにお知らせください。ご記入いただいた個人情報はレッスン実施およびご連絡のみに使用いたします。
          </p>
          <label className="flex min-h-14 cursor-pointer items-center gap-3 rounded-2xl border-2 border-orange-300 bg-white px-4 py-3 text-base font-black text-slate-900">
            <input
              type="checkbox"
              checked={form.agreed}
              onChange={(e) => setForm({ ...form, agreed: e.target.checked })}
              className="h-6 w-6 accent-orange-600"
            />
            <span>上記内容を確認し、同意します</span>
          </label>
          {form.agreedAt && (
            <p className="text-xs font-bold text-emerald-800">同意記録日時：{formatDateTimeJst(form.agreedAt)}</p>
          )}
        </section>

        <Btn type="submit" senior disabled={saving} className="w-full">
          {saving ? '保存中…' : '初回問診票を保存する'}
        </Btn>

        {saved && (
          <p className="flex items-center justify-center gap-1.5 text-base font-black text-emerald-800">
            <CheckCircle2 className="h-5 w-5" />
            初回問診票を保存しました！
          </p>
        )}
      </form>
    </GlassCard>
  );
}
