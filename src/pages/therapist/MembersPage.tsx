import { Camera, Check, ClipboardCheck, Search, UserPlus, Users } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { CHECK_SHEET_EXERCISES, RISK_TAGS } from '../../../shared/constants';
import type { CheckSheetEntry, MemberCheckSheetSummary, MemberListItem } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, PageHeader, RiskTagBadge } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateJst } from '../../lib/format';

export function MembersPage() {
  const nav = useNavigate();
  const [tab, setTab] = useState<'list' | 'checksheet'>('list');
  const [members, setMembers] = useState<MemberListItem[]>([]);
  const [checkSheets, setCheckSheets] = useState<MemberCheckSheetSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [q, setQ] = useState('');
  const [tag, setTag] = useState('');
  const [showNew, setShowNew] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [nameKana, setNameKana] = useState('');
  const [birthDate, setBirthDate] = useState('1955-01-01');
  const [gender, setGender] = useState('女性');
  const [busy, setBusy] = useState(false);

  async function load() {
    setLoading(true);
    try {
      const p = new URLSearchParams();
      if (q) p.set('q', q);
      if (tag) p.set('tag', tag);
      const qs = p.toString();
      const [mems, sheets] = await Promise.all([
        api.get<MemberListItem[]>(`/members${qs ? `?${qs}` : ''}`),
        api.get<MemberCheckSheetSummary[]>('/check-sheets'),
      ]);
      setMembers(mems);
      setCheckSheets(sheets);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '読み込みに失敗しました');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tag]);

  async function onCreate(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    try {
      const res = await api.post<{ id: string }>('/members', { name, nameKana, birthDate, gender });
      nav(`/t/members/${res.id}`);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '登録に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  const days = Array.from({ length: 30 }, (_, i) => i + 1);

  return (
    <div className="space-y-5">
      <PageHeader
        title="参加者（顧客）"
        subtitle="顧客管理・美尻体操30日チェック表の確認"
        action={
          tab === 'list' ? (
            <Btn onClick={() => setShowNew((v) => !v)}>
              <UserPlus className="h-4 w-4" />
              {showNew ? '閉じる' : '新規登録'}
            </Btn>
          ) : null
        }
      />

      <ErrorBanner message={err} />

      {/* タブ切り替え */}
      <div className="flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('list')}
          className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
            tab === 'list'
              ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm'
              : 'bg-white/85 text-slate-900 hover:bg-white'
          }`}
        >
          <Users className="h-4 w-4" />
          顧客一覧 ({members.length})
        </button>
        <button
          type="button"
          onClick={() => setTab('checksheet')}
          className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2.5 text-sm font-extrabold transition ${
            tab === 'checksheet'
              ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white shadow-sm'
              : 'bg-white/85 text-slate-900 hover:bg-white'
          }`}
        >
          <ClipboardCheck className="h-4 w-4" />
          美尻体操チェック表（個人別）
        </button>
      </div>

      {tab === 'list' && (
        <>
          {showNew && (
            <GlassCard>
              <form onSubmit={(e) => void onCreate(e)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="min-w-0">
                  <label htmlFor="m-name" className="mb-1 block text-sm font-extrabold text-slate-800">
                    お名前（必須）
                  </label>
                  <input
                    id="m-name"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="山田 花子"
                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="m-kana" className="mb-1 block text-sm font-extrabold text-slate-800">
                    ふりがな
                  </label>
                  <input
                    id="m-kana"
                    value={nameKana}
                    onChange={(e) => setNameKana(e.target.value)}
                    placeholder="やまだ はなこ"
                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="m-birth" className="mb-1 block text-sm font-extrabold text-slate-800">
                    生年月日
                  </label>
                  <input
                    id="m-birth"
                    type="date"
                    required
                    value={birthDate}
                    onChange={(e) => setBirthDate(e.target.value)}
                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
                  />
                </div>
                <div className="min-w-0">
                  <label htmlFor="m-gender" className="mb-1 block text-sm font-extrabold text-slate-800">
                    性別
                  </label>
                  <select
                    id="m-gender"
                    value={gender}
                    onChange={(e) => setGender(e.target.value)}
                    className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
                  >
                    <option value="女性">女性</option>
                    <option value="男性">男性</option>
                    <option value="その他">その他</option>
                  </select>
                </div>
                <div className="flex justify-end sm:col-span-2">
                  <Btn type="submit" disabled={busy}>
                    {busy ? '登録中…' : '登録して招待QRを発行'}
                  </Btn>
                </div>
              </form>
            </GlassCard>
          )}

          <GlassCard className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void load();
              }}
              className="flex gap-2"
            >
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute top-3.5 left-3.5 h-5 w-5 text-slate-500" />
                <input
                  aria-label="名前や会員IDで検索"
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="お名前・会員ID（WL-0001）で検索"
                  className="w-full rounded-2xl border border-slate-300 bg-white py-3 pr-4 pl-11 text-base font-bold text-slate-900"
                />
              </div>
              <Btn type="submit">検索</Btn>
            </form>

            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setTag('')}
                className={`min-h-10 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                  tag === '' ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white' : 'bg-white text-slate-800'
                }`}
              >
                すべて
              </button>
              {RISK_TAGS.map((t) => (
                <button
                  key={t.code}
                  type="button"
                  onClick={() => setTag(t.code)}
                  className={`min-h-10 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                    tag === t.code
                      ? 'bg-gradient-to-br from-sky-600 to-indigo-600 text-white'
                      : 'bg-white text-slate-800'
                  }`}
                >
                  {t.icon} {t.label}
                </button>
              ))}
            </div>
          </GlassCard>

          {loading ? (
            <LoadingCard />
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {members.map((m) => (
                <GlassCard key={m.id} className="flex h-full flex-col justify-between space-y-2 transition hover:border-sky-600">
                  <Link to={`/t/members/${m.id}`} className="block space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-extrabold text-slate-600">{m.memberCode}</p>
                        <h2 className="text-xl font-black text-slate-900">
                          {m.name} {m.age !== null ? <span className="text-base font-bold">({m.age}歳)</span> : null}
                        </h2>
                      </div>
                      <div className="flex flex-wrap gap-1">
                        {m.hasPersonal && (
                          <span className="rounded-full bg-violet-100 px-2.5 py-1 text-xs font-black text-violet-950">
                            パーソナル
                          </span>
                        )}
                        {m.pendingSuggestions > 0 && (
                          <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-950">
                            AI提案 {m.pendingSuggestions}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {m.tags.map((t) => (
                        <RiskTagBadge key={t} code={t} size="sm" />
                      ))}
                    </div>
                    <p className="text-xs font-bold text-slate-600">
                      最終来所: {m.lastVisitAt ? formatDateJst(m.lastVisitAt) : '未記録'}
                    </p>
                  </Link>
                  {m.hasPersonal && (
                    <div className="pt-1">
                      <Link
                        to={`/t/members/${m.id}/posture/new`}
                        className="inline-flex min-h-10 w-full items-center justify-center gap-1.5 rounded-2xl border border-violet-300 bg-violet-50 px-3 py-2 text-xs font-extrabold text-violet-950 hover:bg-violet-100"
                      >
                        <Camera className="h-3.5 w-3.5" />
                        画像の姿勢分析を行う
                      </Link>
                    </div>
                  )}
                </GlassCard>
              ))}
            </div>
          )}
        </>
      )}

      {/* タブ2: 個人別チェック表（チェック部分のみ確認） */}
      {tab === 'checksheet' && (
        <div className="space-y-3">
          {loading ? (
            <LoadingCard />
          ) : (
            checkSheets.map((s) => {
              const entryMap = new Map<number, CheckSheetEntry>();
              for (const e of s.entries) entryMap.set(e.dayNumber, e);

              return (
                <GlassCard key={s.memberId} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <Link
                        to={`/t/members/${s.memberId}`}
                        className="text-lg font-black text-slate-900 underline decoration-slate-400"
                      >
                        {s.memberName}
                      </Link>
                      {s.memberCode && <span className="ml-2 text-xs font-extrabold text-slate-600">{s.memberCode}</span>}
                      {s.goalText && <p className="text-xs font-bold text-slate-700">目標: {s.goalText}</p>}
                    </div>
                    <div className="flex items-center gap-2 text-xs font-black">
                      <span className="rounded-full bg-emerald-100 px-3 py-1 text-emerald-950">
                        2種目以上: {s.qualifiedDays} / 30日
                      </span>
                      <span className="rounded-full bg-slate-100 px-3 py-1 text-slate-800">
                        記録日数: {s.completedDays}日
                      </span>
                    </div>
                  </div>

                  {/* 30日×4種目のチェック部分マトリクス（何日目が何月何日か表示） */}
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[760px] border-collapse text-center text-xs">
                      <thead>
                        <tr className="border-b border-slate-300 text-slate-700">
                          <th className="py-1.5 pr-2 text-left font-black whitespace-nowrap">運動項目</th>
                          {days.map((d) => {
                            const cdate = entryMap.get(d)?.checkedDate;
                            const md =
                              cdate && cdate.length >= 10
                                ? `${Number(cdate.slice(5, 7))}/${Number(cdate.slice(8, 10))}`
                                : '';
                            return (
                              <th key={d} className="w-8 py-1 font-extrabold leading-tight">
                                <span className="block">{d}</span>
                                <span className="block text-[10px] font-bold text-slate-500">{md || '-'}</span>
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {CHECK_SHEET_EXERCISES.map((ex) => (
                          <tr key={ex.id}>
                            <td className="py-1.5 pr-2 text-left font-bold text-slate-900 whitespace-nowrap">
                              {ex.num}. {ex.label}
                            </td>
                            {days.map((d) => {
                              const done = entryMap.get(d)?.items.includes(ex.id) ?? false;
                              return (
                                <td key={d} className="py-1.5">
                                  {done ? (
                                    <span
                                      aria-label={`${d}日目 ${ex.label} 実施`}
                                      className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-600 text-white"
                                    >
                                      <Check className="h-3 w-3" />
                                    </span>
                                  ) : (
                                    <span className="text-slate-300">・</span>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </GlassCard>
              );
            })
          )}
        </div>
      )}
    </div>
  );
}
