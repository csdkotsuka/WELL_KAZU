import { Dumbbell, Mic, MicOff, Plus, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { PSPO_MACHINES } from '../../../shared/constants';
import type { MachineLoadLog, PtEvalRecord } from '../../../shared/types';
import { ApiClientError, api } from '../../lib/api';
import {
  startGeminiLiveTranscription,
  type LiveTranscribeSession,
  type LiveTranscribeStatus,
} from '../../lib/geminiLive';
import { Btn, ErrorBanner, GlassCard } from '../ui';

function todayJstStr(): string {
  const jst = new Date(Date.now() + 9 * 3600_000);
  return jst.toISOString().slice(0, 10);
}

function shortDateLabel(dateStr: string): string {
  const parts = dateStr.split('-');
  if (parts.length !== 3) return dateStr;
  return `${Number(parts[1])}/${Number(parts[2])}`;
}

export function PtPhysicalExamTab({ memberId, eventId }: { memberId: string; eventId: string }) {
  const [records, setRecords] = useState<PtEvalRecord[]>([]);
  const [evalDate, setEvalDate] = useState(todayJstStr);
  const [note, setNote] = useState('');
  const [interimText, setInterimText] = useState('');
  const [liveStatus, setLiveStatus] = useState<LiveTranscribeStatus>('idle');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [savedMsg, setSavedMsg] = useState<string | null>(null);
  const sessionRef = useRef<LiveTranscribeSession | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.get<PtEvalRecord[]>(`/members/${memberId}/pt-evals`);
      setRecords(list);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '理学的検査の読み込みに失敗しました');
    }
  }, [memberId]);

  useEffect(() => {
    void load();
    return () => {
      sessionRef.current?.stop();
    };
  }, [load]);

  async function toggleVoice() {
    if (liveStatus === 'listening' || liveStatus === 'connecting') {
      sessionRef.current?.stop();
      sessionRef.current = null;
      return;
    }
    if (liveStatus === 'stopping') return;
    setErr(null);
    setInterimText('');
    try {
      const session = await startGeminiLiveTranscription({
        onStatus: setLiveStatus,
        onInterim: setInterimText,
        onFinal: (text) => {
          setNote((prev) => (prev ? `${prev} ${text}` : text));
        },
        onError: (msg) => {
          setErr(msg);
          sessionRef.current = null;
        },
      });
      sessionRef.current = session;
    } catch {
      sessionRef.current = null;
    }
  }

  async function save() {
    if (!note.trim()) return;
    setBusy(true);
    setErr(null);
    setSavedMsg(null);
    try {
      await api.post(`/members/${memberId}/pt-evals`, {
        eventId,
        evalDate,
        note: note.trim(),
      });
      setNote('');
      setSavedMsg('理学的検査の記録を保存しました。');
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function remove(evalId: string) {
    setErr(null);
    try {
      await api.del(`/members/${memberId}/pt-evals/${evalId}`);
      await load();
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '削除に失敗しました');
    }
  }

  const isActive = liveStatus === 'listening' || liveStatus === 'connecting';

  return (
    <div className="space-y-4">
      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-lg font-black text-slate-900">理学的検査（PT評価メモ）</h2>
          <button
            type="button"
            disabled={liveStatus === 'stopping'}
            onClick={() => void toggleVoice()}
            className={`inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold transition ${
              isActive
                ? 'bg-rose-600 text-white shadow-sm'
                : 'border border-orange-300 bg-orange-50 text-orange-950 hover:bg-orange-100'
            }`}
          >
            {isActive ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {liveStatus === 'connecting'
              ? '接続中…'
              : liveStatus === 'listening'
                ? '音声入力を停止'
                : liveStatus === 'stopping'
                  ? '確定中…'
                  : '音声で入力する'}
          </button>
        </div>

        <ErrorBanner message={err} />

        <div>
          <label htmlFor="pt-eval-date" className="mb-1 block text-xs font-extrabold text-slate-800">
            検査日
          </label>
          <input
            id="pt-eval-date"
            type="date"
            value={evalDate}
            onChange={(e) => setEvalDate(e.target.value)}
            className="w-full max-w-xs rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="pt-eval-note" className="mb-1 block text-xs font-extrabold text-slate-800">
            検査所見（ROM / MMT / 整形外科的テスト / 動作評価など）
          </label>
          <textarea
            id="pt-eval-note"
            rows={5}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="例：肩関節外転 右140°/左165°、インピンジメントサイン陰性。SLR 右65°でハムストリングス張りあり。"
            className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-3 text-base font-bold text-slate-900"
          />
          {liveStatus === 'listening' && (
            <p className="mt-2 rounded-xl border border-orange-200 bg-orange-50/90 px-3 py-2 text-sm font-bold text-orange-950">
              {interimText ? `聞き取り中：${interimText}` : 'マイクで話しかけてください…'}
            </p>
          )}
        </div>

        <Btn disabled={busy || !note.trim()} onClick={() => void save()} className="w-full">
          {busy ? '保存中…' : '理学的検査を記録する'}
        </Btn>

        {savedMsg && (
          <p className="rounded-2xl bg-emerald-100 p-3 text-center text-sm font-black text-emerald-950">{savedMsg}</p>
        )}
      </GlassCard>

      <GlassCard className="space-y-3">
        <h3 className="text-base font-black text-slate-900">記録履歴（{records.length}件）</h3>
        {records.length === 0 ? (
          <p className="text-sm font-bold text-slate-600">まだ理学的検査の記録がありません。</p>
        ) : (
          <ul className="space-y-2.5">
            {records.map((r) => (
              <li key={r.id} className="rounded-2xl border border-slate-200 bg-white p-3.5">
                <div className="mb-1.5 flex items-center justify-between gap-2">
                  <span className="rounded-full bg-orange-100 px-2.5 py-0.5 text-xs font-black text-orange-950">
                    {r.evalDate}
                  </span>
                  <button
                    type="button"
                    aria-label="記録を削除"
                    onClick={() => void remove(r.id)}
                    className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-500 hover:bg-rose-50 hover:text-rose-700"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
                <p className="whitespace-pre-wrap text-sm leading-relaxed font-bold text-slate-900">{r.note}</p>
              </li>
            ))}
          </ul>
        )}
      </GlassCard>
    </div>
  );
}

export function MachineLoadMatrixTab({ memberId }: { memberId: string }) {
  const [logs, setLogs] = useState<MachineLoadLog[]>([]);
  const [extraDates, setExtraDates] = useState<string[]>([todayJstStr()]);
  const [newDate, setNewDate] = useState(todayJstStr);
  const [savingCell, setSavingCell] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const list = await api.get<MachineLoadLog[]>(`/members/${memberId}/machine-loads`);
      setLogs(list);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'マシン負荷の読み込みに失敗しました');
    }
  }, [memberId]);

  useEffect(() => {
    void load();
  }, [load]);

  const dates = useMemo(() => {
    const set = new Set<string>(extraDates);
    for (const l of logs) set.add(l.logDate);
    return Array.from(set).sort();
  }, [extraDates, logs]);

  const valueMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const l of logs) m.set(`${l.machineId}__${l.logDate}`, l.loadValue);
    return m;
  }, [logs]);

  async function upsert(machineId: string, logDate: string, loadValue: string) {
    const key = `${machineId}__${logDate}`;
    setSavingCell(key);
    setErr(null);
    try {
      await api.put(`/members/${memberId}/machine-loads`, {
        machineId,
        logDate,
        loadValue: loadValue.trim(),
      });
      setLogs((prev) => {
        const rest = prev.filter((x) => !(x.machineId === machineId && x.logDate === logDate));
        if (!loadValue.trim()) return rest;
        return [...rest, { machineId, logDate, loadValue: loadValue.trim(), updatedAt: new Date().toISOString() }];
      });
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '負荷の保存に失敗しました');
    } finally {
      setSavingCell(null);
    }
  }

  function addDateColumn() {
    if (!newDate) return;
    setExtraDates((prev) => (prev.includes(newDate) ? prev : [...prev, newDate]));
  }

  return (
    <GlassCard className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
          <Dumbbell className="h-5 w-5 text-orange-700" />
          トレーニングマシン負荷記録（kg）
        </h2>

        <div className="flex items-center gap-2">
          <input
            type="date"
            aria-label="追加する日付"
            value={newDate}
            onChange={(e) => setNewDate(e.target.value)}
            className="min-h-12 w-40 rounded-2xl border border-slate-300 bg-white px-3 py-1.5 text-sm font-bold text-slate-900"
          />
          <Btn
            variant="secondary"
            onClick={addDateColumn}
            className="min-h-12 shrink-0 gap-1.5 whitespace-nowrap px-3.5 py-1.5 text-sm leading-tight"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span className="text-center leading-tight">
              <span className="block">日付を</span>
              <span className="block">追加</span>
            </span>
          </Btn>
        </div>
      </div>

      <ErrorBanner message={err} />

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-max border-collapse text-sm">
          <thead>
            <tr className="bg-slate-100 text-left">
              <th className="sticky left-0 z-10 border-b border-r border-slate-200 bg-slate-100 px-3 py-2.5 text-xs font-black text-slate-800">
                マシン名・ターゲット筋
              </th>
              {dates.map((d) => (
                <th
                  key={d}
                  className="min-w-24 border-b border-slate-200 px-2 py-2.5 text-center text-xs font-black text-slate-800"
                >
                  {shortDateLabel(d)}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {PSPO_MACHINES.map((m) => (
              <tr key={m.id} className="border-b border-slate-100 last:border-b-0">
                <th className="sticky left-0 z-10 border-r border-slate-200 bg-white px-2.5 py-2 text-left align-middle">
                  <div className="flex min-w-44 max-w-60 items-center gap-2.5">
                    <img
                      src={m.imageUrl}
                      alt={m.name}
                      loading="lazy"
                      className="h-12 w-12 shrink-0 rounded-xl border border-slate-200 bg-white object-contain p-0.5"
                    />
                    <div className="min-w-0">
                      <span className="block text-sm leading-snug font-extrabold text-slate-900">{m.name}</span>
                      <span className="block text-[11px] leading-snug font-bold text-slate-600">{m.targetMuscle}</span>
                    </div>
                  </div>
                </th>
                {dates.map((d) => {
                  const key = `${m.id}__${d}`;
                  const initial = valueMap.get(key) ?? '';
                  return (
                    <td key={key} className="px-1.5 py-1.5 text-center">
                      <input
                        key={`${key}__${initial}`}
                        type="text"
                        inputMode="decimal"
                        pattern="[0-9.]*"
                        aria-label={`${m.name} ${d} の負荷`}
                        defaultValue={initial}
                        placeholder="—"
                        onBlur={(e) => {
                          if (e.target.value.trim() !== initial) {
                            void upsert(m.id, d, e.target.value);
                          }
                        }}
                        className={`w-20 rounded-xl border px-2 py-2 text-center text-base font-black text-slate-900 transition focus:border-orange-500 focus:outline-none focus:ring-2 focus:ring-orange-200 ${
                          savingCell === key
                            ? 'border-orange-400 bg-orange-50'
                            : 'border-slate-200 bg-slate-50'
                        }`}
                      />
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-right text-[11px] font-bold text-slate-500">
        ※マシン画像引用：
        <a
          href="https://pspo.jp/"
          target="_blank"
          rel="noopener noreferrer"
          className="underline hover:text-slate-700"
        >
          P・SPO
        </a>
      </p>
    </GlassCard>
  );
}
