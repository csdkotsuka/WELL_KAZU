import { ArrowLeft, Mic, MicOff, Save, Sparkles, Table2 } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { findRiskTag, type RiskTagCode } from '../../../shared/constants';
import type { AiKarte } from '../../../shared/schemas';
import { Btn, ErrorBanner, GlassCard, PageHeader, RiskTagBadge } from '../../components/ui';
import {
  createInitialRomMmtMap,
  RomMmtGrid,
  romMmtToMeasurements,
  type RomMmtMap,
} from '../../components/voice/RomMmtGrid';
import { ApiClientError, api } from '../../lib/api';

interface SpeechRecognitionEventLike {
  results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }>;
}
interface SpeechRecognitionLike {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

export function VoiceKartePage() {
  const { id: memberId } = useParams();
  const nav = useNavigate();

  const [transcript, setTranscript] = useState('');
  const [listening, setListening] = useState(false);
  const recRef = useRef<SpeechRecognitionLike | null>(null);
  const shouldListenRef = useRef(false);

  const [soapS, setSoapS] = useState('');
  const [soapO, setSoapO] = useState('');
  const [soapA, setSoapA] = useState('');
  const [soapP, setSoapP] = useState('');
  const [measurements, setMeasurements] = useState<AiKarte['measurements']>([]);
  const [romMmt, setRomMmt] = useState<RomMmtMap>(() => createInitialRomMmtMap());
  const [showRomGrid, setShowRomGrid] = useState(true);
  const [contraindications, setContraindications] = useState<AiKarte['contraindications']>([]);
  const [suggestedTags, setSuggestedTags] = useState<AiKarte['suggestedTags']>([]);
  const [approvedTags, setApprovedTags] = useState<RiskTagCode[]>([]);
  const [aiGenerated, setAiGenerated] = useState(false);

  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    return () => {
      shouldListenRef.current = false;
      recRef.current?.stop();
    };
  }, []);

  function toggleSpeech() {
    if (listening) {
      shouldListenRef.current = false;
      recRef.current?.stop();
      setListening(false);
      return;
    }
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionLike;
      webkitSpeechRecognition?: new () => SpeechRecognitionLike;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) {
      setErr('このブラウザは音声認識（Web Speech API）に非対応です。下のテキスト欄に直接入力してください。');
      return;
    }
    shouldListenRef.current = true;
    const rec = new Ctor();
    rec.lang = 'ja-JP';
    rec.continuous = true;
    rec.interimResults = false;
    rec.onresult = (ev) => {
      let added = '';
      for (let i = 0; i < ev.results.length; i++) {
        const res = ev.results[i];
        if (res && res.isFinal && res[0]) added += res[0].transcript + '。';
      }
      if (added) setTranscript((prev) => (prev ? `${prev}\n${added}` : added));
    };
    rec.onerror = () => {
      // 無音タイムアウト等では onend の自動再起動に任せる
    };
    rec.onend = () => {
      if (shouldListenRef.current) {
        window.setTimeout(() => {
          try {
            if (shouldListenRef.current) rec.start();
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

  async function onStructure() {
    if (!memberId || !transcript.trim()) return;
    setErr(null);
    setBusy(true);
    try {
      const res = await api.post<AiKarte & { mode: string }>('/karte/structure', { memberId, transcript });
      setSoapS(res.soap.s);
      setSoapO(res.soap.o);
      setSoapA(res.soap.a);
      setSoapP(res.soap.p);
      setMeasurements(res.measurements);
      setContraindications(res.contraindications);
      setSuggestedTags(res.suggestedTags);
      setApprovedTags(res.suggestedTags.map((t) => t.code));
      setAiGenerated(true);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : 'AI整形に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  async function onSave() {
    if (!memberId) return;
    setErr(null);
    setBusy(true);
    try {
      const gridMeasurements = romMmtToMeasurements(romMmt);
      await api.post(`/members/${memberId}/karte`, {
        eventId: null,
        transcript,
        audioKey: null,
        soap: { s: soapS, o: soapO, a: soapA, p: soapP },
        measurements: [...measurements, ...gridMeasurements],
        contraindications,
        aiGenerated,
        approvedTags,
      });
      nav(`/t/members/${memberId}`);
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '保存に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <PageHeader
        title="音声カルテ記録（VoiceKarte）"
        subtitle="音声入力からSOAP形式・禁忌判定を自動生成"
        backTo={
          <Link to={`/t/members/${memberId}`} className="inline-flex items-center gap-1 text-sm font-extrabold text-slate-700">
            <ArrowLeft className="h-4 w-4" />
            顧客詳細へ戻る
          </Link>
        }
      />

      <ErrorBanner message={err} />

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="text-lg font-black text-slate-900">1. 音声入力 / メモ</h2>
          <div className="flex gap-2">
            <Btn variant={listening ? 'danger' : 'primary'} onClick={toggleSpeech}>
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {listening ? '音声入力を停止' : '音声入力を開始'}
            </Btn>
            <Btn
              variant="secondary"
              onClick={() =>
                setTranscript(
                  '右膝の痛みはNRS 3程度で前回より少し楽。階段の下りで少し痛む。深いスクワットと正座は禁止。椅子での膝伸ばしとかかと上げを継続する。',
                )
              }
            >
              例文を入れる
            </Btn>
          </div>
        </div>

        <textarea
          aria-label="音声文字起こし"
          rows={4}
          value={transcript}
          onChange={(e) => setTranscript(e.target.value)}
          placeholder="マイクボタンを押して話すか、ここへ施術メモを入力してください…"
          className="w-full rounded-2xl border border-slate-300 bg-white p-4 text-base font-bold text-slate-900"
        />

        <Btn disabled={busy || !transcript.trim()} onClick={() => void onStructure()}>
          <Sparkles className="h-4 w-4" />
          {busy ? 'AI解析中…' : 'GeminiでSOAP整形・禁忌判定'}
        </Btn>
      </GlassCard>

      <GlassCard className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="flex items-center gap-2 text-lg font-black text-slate-900">
            <Table2 className="h-5 w-5 text-sky-700" />
            ROM / MMT 検査表（音声対応）
          </h2>
          <Btn variant="secondary" type="button" onClick={() => setShowRomGrid((v) => !v)}>
            {showRomGrid ? '検査表をたたむ' : '検査表を開く'}
          </Btn>
        </div>
        {showRomGrid && <RomMmtGrid values={romMmt} onChange={setRomMmt} />}
      </GlassCard>

      <GlassCard className="space-y-4">
        <h2 className="text-lg font-black text-slate-900">2. SOAP・禁忌の確認（編集して保存）</h2>
        <div className="grid gap-3 sm:grid-cols-2">
          {(
            [
              ['S（主観的情報）', soapS, setSoapS],
              ['O（客観的所見）', soapO, setSoapO],
              ['A（評価）', soapA, setSoapA],
              ['P（計画）', soapP, setSoapP],
            ] as const
          ).map(([label, val, setter]) => (
            <div key={label}>
              <label className="mb-1 block text-sm font-extrabold text-slate-800">{label}</label>
              <textarea
                rows={3}
                value={val}
                onChange={(e) => setter(e.target.value)}
                className="w-full rounded-2xl border border-slate-300 bg-white p-3 text-sm font-bold text-slate-900"
              />
            </div>
          ))}
        </div>

        {contraindications.length > 0 && (
          <div className="rounded-2xl border-2 border-rose-400 bg-rose-50 p-4">
            <p className="text-sm font-black text-rose-900">AIが判定した禁忌エクササイズ</p>
            <ul className="mt-1 space-y-1 text-sm font-bold text-rose-950">
              {contraindications.map((c, idx) => (
                <li key={idx}>
                  × {c.name}：{c.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {suggestedTags.length > 0 && (
          <div className="space-y-2">
            <p className="text-sm font-extrabold text-slate-800">承認して付与するリスクタグ（参考情報）</p>
            <div className="flex flex-wrap gap-2">
              {suggestedTags.map((t) => {
                const checked = approvedTags.includes(t.code);
                const def = findRiskTag(t.code);
                return (
                  <label
                    key={t.code}
                    className={`flex cursor-pointer items-center gap-2 rounded-2xl border px-3 py-2 text-sm font-bold ${
                      checked ? 'border-slate-900 bg-white' : 'border-slate-200 bg-white/60'
                    }`}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setApprovedTags((prev) =>
                          prev.includes(t.code) ? prev.filter((x) => x !== t.code) : [...prev, t.code],
                        )
                      }
                      className="h-4 w-4 accent-slate-900"
                    />
                    <RiskTagBadge code={t.code} size="sm" />
                    <span className="text-xs text-slate-700">{def ? t.reason : ''}</span>
                  </label>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex justify-end">
          <Btn disabled={busy} onClick={() => void onSave()}>
            <Save className="h-4 w-4" />
            カルテを保存する
          </Btn>
        </div>
      </GlassCard>
    </div>
  );
}
