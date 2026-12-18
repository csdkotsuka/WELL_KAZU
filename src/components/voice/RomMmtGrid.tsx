import { ChevronLeft, ChevronRight, Mic, MicOff, Trash2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { PT_ROM_MMT_TEMPLATES } from '../../../shared/constants';
import type { AiKarte } from '../../../shared/schemas';
import { Btn } from '../ui';

type FieldKind = 'romR' | 'romL' | 'mmtR' | 'mmtL';
const FIELD_ORDER: readonly FieldKind[] = ['romR', 'romL', 'mmtR', 'mmtL'];
const FIELD_LABEL: Record<FieldKind, string> = {
  romR: 'ROM 右(°)',
  romL: 'ROM 左(°)',
  mmtR: 'MMT 右(0-5)',
  mmtL: 'MMT 左(0-5)',
};

export type RomMmtRowState = Record<FieldKind, string>;
export type RomMmtMap = Record<string, RomMmtRowState>;

interface SpeechEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
  resultIndex?: number;
}
interface SpeechRecLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function createInitialRomMmtMap(): RomMmtMap {
  const m: RomMmtMap = {};
  for (const t of PT_ROM_MMT_TEMPLATES) {
    m[t.key] = { romR: '', romL: '', mmtR: '', mmtL: '' };
  }
  return m;
}

export function romMmtToMeasurements(map: RomMmtMap): AiKarte['measurements'] {
  const out: AiKarte['measurements'] = [];
  for (const t of PT_ROM_MMT_TEMPLATES) {
    const row = map[t.key];
    if (!row) continue;
    if (row.romR.trim() !== '') out.push({ item: `ROM ${t.joint}${t.motion}`, value: `${row.romR}°`, side: '右' });
    if (row.romL.trim() !== '') out.push({ item: `ROM ${t.joint}${t.motion}`, value: `${row.romL}°`, side: '左' });
    if (row.mmtR.trim() !== '') out.push({ item: `MMT ${t.joint}${t.motion}`, value: row.mmtR, side: '右' });
    if (row.mmtL.trim() !== '') out.push({ item: `MMT ${t.joint}${t.motion}`, value: row.mmtL, side: '左' });
  }
  return out;
}

function normalizeSpokenNumber(raw: string): string | null {
  let s = raw.trim().replace(/[度ど°\s]/g, '');
  const map: Record<string, string> = {
    零: '0', ぜろ: '0', ゼロ: '0',
    一: '1', いち: '1',
    二: '2', に: '2',
    三: '3', さん: '3',
    四: '4', し: '4', よん: '4',
    五: '5', ご: '5',
    六: '6', ろく: '6',
    七: '7', しち: '7', なな: '7',
    八: '8', はち: '8',
    九: '9', きゅう: '9', く: '9',
  };
  if (s in map) return map[s] ?? null;
  for (const [k, v] of Object.entries(map)) {
    s = s.replaceAll(k, v);
  }
  const m = s.match(/\d+/);
  return m ? m[0] : null;
}

function cellHighlightClass(field: FieldKind, value: string, refRom: number): string {
  if (value.trim() === '') return 'bg-white';
  const n = Number(value);
  if (!Number.isFinite(n)) return 'bg-white';
  if (field === 'romR' || field === 'romL') {
    if (refRom > 0 && n < refRom * 0.8) return 'bg-rose-100 border-rose-500 text-rose-950';
    return 'bg-white';
  }
  if (n < 3) return 'bg-rose-100 border-rose-500 text-rose-950';
  if (n < 5) return 'bg-amber-100 border-amber-500 text-amber-950';
  return 'bg-white';
}

export function RomMmtGrid({
  values,
  onChange,
}: {
  values: RomMmtMap;
  onChange: (next: RomMmtMap) => void;
}) {
  const [cursorRow, setCursorRow] = useState(0);
  const [cursorCol, setCursorCol] = useState(0);
  const [listening, setListening] = useState(false);
  const [lastHeard, setLastHeard] = useState<string>('');
  const [voiceErr, setVoiceErr] = useState<string | null>(null);

  const shouldRunRef = useRef(false);
  const recRef = useRef<SpeechRecLike | null>(null);
  const cursorRef = useRef({ row: 0, col: 0 });
  const valuesRef = useRef(values);

  useEffect(() => {
    cursorRef.current = { row: cursorRow, col: cursorCol };
  }, [cursorRow, cursorCol]);

  useEffect(() => {
    valuesRef.current = values;
  }, [values]);

  useEffect(() => {
    return () => {
      shouldRunRef.current = false;
      recRef.current?.stop();
    };
  }, []);

  function moveCursor(delta: number) {
    const totalCols = FIELD_ORDER.length;
    const totalCells = PT_ROM_MMT_TEMPLATES.length * totalCols;
    const idx = cursorRef.current.row * totalCols + cursorRef.current.col;
    const nextIdx = Math.max(0, Math.min(totalCells - 1, idx + delta));
    const r = Math.floor(nextIdx / totalCols);
    const c = nextIdx % totalCols;
    cursorRef.current = { row: r, col: c };
    setCursorRow(r);
    setCursorCol(c);
  }

  function updateCell(rowKey: string, field: FieldKind, val: string) {
    const cur = valuesRef.current;
    const prevRow = cur[rowKey] ?? { romR: '', romL: '', mmtR: '', mmtL: '' };
    const next: RomMmtMap = { ...cur, [rowKey]: { ...prevRow, [field]: val } };
    valuesRef.current = next;
    onChange(next);
  }

  function handleSpoken(text: string) {
    setLastHeard(text);
    const trimmed = text.trim();
    if (/^(次|つぎ|パス)$/.test(trimmed)) {
      moveCursor(1);
      return;
    }
    if (/^(戻る|もどる|前|まえ)$/.test(trimmed)) {
      moveCursor(-1);
      return;
    }
    if (/^(クリア|消して|けして)$/.test(trimmed)) {
      const tpl = PT_ROM_MMT_TEMPLATES[cursorRef.current.row];
      const field = FIELD_ORDER[cursorRef.current.col];
      if (tpl && field) updateCell(tpl.key, field, '');
      return;
    }
    const num = normalizeSpokenNumber(trimmed);
    if (num !== null) {
      const n = Number(num);
      const tpl = PT_ROM_MMT_TEMPLATES[cursorRef.current.row];
      const field = FIELD_ORDER[cursorRef.current.col];
      if (!tpl || !field) return;
      const isMmt = field === 'mmtR' || field === 'mmtL';
      if (isMmt && (n < 0 || n > 5)) return;
      if (!isMmt && (n < 0 || n > 360)) return;
      updateCell(tpl.key, field, String(n));
      moveCursor(1);
    }
  }

  function startVoice() {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecLike;
      webkitSpeechRecognition?: new () => SpeechRecLike;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setVoiceErr('このブラウザは音声認識に非対応です。表のセルを直接入力してください。');
      return;
    }
    setVoiceErr(null);
    shouldRunRef.current = true;
    const rec = new Ctor();
    rec.lang = 'ja-JP';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      const startIdx = ev.resultIndex ?? ev.results.length - 1;
      for (let i = startIdx; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res && res.isFinal && res[0]) {
          handleSpoken(res[0].transcript);
        }
      }
    };
    rec.onerror = () => {
      // ネットワーク・無音以外の停止は onend に任せる
    };
    rec.onend = () => {
      if (shouldRunRef.current) {
        window.setTimeout(() => {
          try {
            if (shouldRunRef.current) rec.start();
          } catch {
            setListening(false);
          }
        }, 300);
      } else {
        setListening(false);
      }
    };
    recRef.current = rec;
    rec.start();
    setListening(true);
  }

  function stopVoice() {
    shouldRunRef.current = false;
    recRef.current?.stop();
    setListening(false);
  }

  const activeTpl = PT_ROM_MMT_TEMPLATES[cursorRow];
  const activeField = FIELD_ORDER[cursorCol];

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm font-bold text-slate-800">
          選択中：
          <span className="ml-1 rounded-xl bg-slate-900 px-2.5 py-1 text-xs font-black text-white">
            {activeTpl ? `${activeTpl.joint} ${activeTpl.motion}` : '-'} / {activeField ? FIELD_LABEL[activeField] : '-'}
          </span>
        </div>

        <div className="flex flex-wrap gap-2">
          <Btn variant="secondary" type="button" onClick={() => moveCursor(-1)} aria-label="前のセルへ">
            <ChevronLeft className="h-4 w-4" />
            前へ
          </Btn>
          <Btn variant="secondary" type="button" onClick={() => moveCursor(1)} aria-label="次のセルへ">
            次へ
            <ChevronRight className="h-4 w-4" />
          </Btn>
          <Btn
            type="button"
            variant={listening ? 'danger' : 'primary'}
            onClick={() => (listening ? stopVoice() : startVoice())}
          >
            {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
            {listening ? '音声入力を停止' : '音声で表に入力'}
          </Btn>
          <Btn variant="secondary" type="button" onClick={() => onChange(createInitialRomMmtMap())}>
            <Trash2 className="h-4 w-4" />
            リセット
          </Btn>
        </div>
      </div>

      {voiceErr && <p className="rounded-xl bg-amber-50 px-3 py-2 text-xs font-bold text-amber-950">{voiceErr}</p>}
      {lastHeard && (
        <p className="text-xs font-bold text-slate-700">
          認識結果：「{lastHeard}」（「次」「戻る」「クリア」も音声で使えます）
        </p>
      )}

      <p className="text-xs font-bold text-slate-700">
        赤色：ROMが参考値の80%未満 または MMT 3未満 ／ 黄色：MMT 3〜4
      </p>

      <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white">
        <table className="w-full min-w-[600px] text-left text-sm">
          <thead className="bg-slate-100 text-xs font-black text-slate-800">
            <tr>
              <th className="px-3 py-2">関節 / 運動</th>
              <th className="px-2 py-2 text-center">参考(°)</th>
              <th className="px-2 py-2 text-center">ROM 右</th>
              <th className="px-2 py-2 text-center">ROM 左</th>
              <th className="px-2 py-2 text-center">MMT 右</th>
              <th className="px-2 py-2 text-center">MMT 左</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {PT_ROM_MMT_TEMPLATES.map((tpl, rIdx) => {
              const row = values[tpl.key] ?? { romR: '', romL: '', mmtR: '', mmtL: '' };
              return (
                <tr key={tpl.key}>
                  <td className="px-3 py-2 font-bold text-slate-900 whitespace-nowrap">
                    {tpl.joint} <span className="text-xs text-slate-700">{tpl.motion}</span>
                  </td>
                  <td className="px-2 py-2 text-center text-xs font-bold text-slate-600">{tpl.refRom}</td>
                  {FIELD_ORDER.map((field, cIdx) => {
                    const isFocused = rIdx === cursorRow && cIdx === cursorCol;
                    const val = row[field];
                    const hl = cellHighlightClass(field, val, tpl.refRom);
                    const isMmt = field === 'mmtR' || field === 'mmtL';
                    return (
                      <td key={field} className="px-1.5 py-1.5">
                        <input
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={isMmt ? 5 : 360}
                          value={val}
                          onFocus={() => {
                            setCursorRow(rIdx);
                            setCursorCol(cIdx);
                          }}
                          onChange={(e) => updateCell(tpl.key, field, e.target.value)}
                          aria-label={`${tpl.joint}${tpl.motion} ${FIELD_LABEL[field]}`}
                          className={`w-full min-w-16 rounded-xl border px-2 py-2 text-center text-sm font-black outline-none ${hl} ${
                            isFocused ? 'ring-2 ring-slate-900' : 'border-slate-300'
                          }`}
                        />
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
