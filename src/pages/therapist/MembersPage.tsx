import { Search, UserPlus } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { RISK_TAGS } from '../../../shared/constants';
import type { MemberListItem } from '../../../shared/types';
import { Btn, ErrorBanner, GlassCard, LoadingCard, PageHeader, RiskTagBadge } from '../../components/ui';
import { ApiClientError, api } from '../../lib/api';
import { formatDateJst } from '../../lib/format';

export function MembersPage() {
  const nav = useNavigate();
  const [members, setMembers] = useState<MemberListItem[]>([]);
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
      setMembers(await api.get<MemberListItem[]>(`/members${qs ? `?${qs}` : ''}`));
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

  return (
    <div className="space-y-5">
      <PageHeader
        title="参加者（顧客）一覧"
        subtitle="統合タイムライン・問診・音声カルテ・姿勢分析・処方"
        action={
          <Btn onClick={() => setShowNew((v) => !v)}>
            <UserPlus className="h-4 w-4" />
            {showNew ? '閉じる' : '新規登録'}
          </Btn>
        }
      />

      <ErrorBanner message={err} />

      {showNew && (
        <GlassCard>
          <form onSubmit={(e) => void onCreate(e)} className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor="m-name" className="mb-1 block text-sm font-extrabold text-slate-800">
                お名前（必須）
              </label>
              <input
                id="m-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="山田 花子"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="m-kana" className="mb-1 block text-sm font-extrabold text-slate-800">
                フリガナ
              </label>
              <input
                id="m-kana"
                value={nameKana}
                onChange={(e) => setNameKana(e.target.value)}
                placeholder="ヤマダ ハナコ"
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="m-birth" className="mb-1 block text-sm font-extrabold text-slate-800">
                生年月日
              </label>
              <input
                id="m-birth"
                type="date"
                required
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="m-gender" className="mb-1 block text-sm font-extrabold text-slate-800">
                性別
              </label>
              <select
                id="m-gender"
                value={gender}
                onChange={(e) => setGender(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
              >
                <option value="女性">女性</option>
                <option value="男性">男性</option>
                <option value="その他">その他</option>
              </select>
            </div>
            <div className="sm:col-span-2 flex justify-end">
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
              tag === '' ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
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
                tag === t.code ? 'bg-slate-900 text-white' : 'bg-white text-slate-800'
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
            <Link key={m.id} to={`/t/members/${m.id}`} className="block">
              <GlassCard className="h-full space-y-2 transition hover:border-slate-900">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <p className="text-xs font-extrabold text-slate-600">{m.memberCode}</p>
                    <h2 className="text-xl font-black text-slate-900">
                      {m.name} {m.age !== null ? <span className="text-base font-bold">({m.age}歳)</span> : null}
                    </h2>
                  </div>
                  {m.pendingSuggestions > 0 && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-1 text-xs font-black text-amber-950">
                      AI提案 {m.pendingSuggestions}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {m.tags.map((t) => (
                    <RiskTagBadge key={t} code={t} size="sm" />
                  ))}
                </div>
                <p className="text-xs font-bold text-slate-600">
                  最終来所: {m.lastVisitAt ? formatDateJst(m.lastVisitAt) : '未記録'}
                </p>
              </GlassCard>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
