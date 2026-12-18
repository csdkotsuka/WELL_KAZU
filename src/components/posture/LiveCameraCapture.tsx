import { Camera, RefreshCw, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { POSE_GUIDE_META, POSE_GUIDE_MODES, type PoseGuideMode } from '../../../shared/constants';
import { Btn } from '../ui';

function PoseOverlay({ mode }: { mode: PoseGuideMode }) {
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
    >
      {/* 中央縦軸 / 重心線 */}
      <line x1="50" y1="6" x2="50" y2="94" stroke="rgba(56,189,248,0.9)" strokeWidth="0.6" strokeDasharray="2 2" />

      {mode === 'front' && (
        <>
          <line x1="15" y1="24" x2="85" y2="24" stroke="rgba(52,211,153,0.9)" strokeWidth="0.6" />
          <line x1="20" y1="52" x2="80" y2="52" stroke="rgba(251,191,36,0.9)" strokeWidth="0.6" />
          <ellipse cx="50" cy="15" rx="7" ry="8" fill="none" stroke="rgba(255,255,255,0.75)" strokeWidth="0.6" />
        </>
      )}

      {mode === 'side' && (
        <>
          <circle cx="50" cy="14" r="2.2" fill="none" stroke="rgba(251,191,36,0.95)" strokeWidth="0.6" />
          <circle cx="50" cy="25" r="2.2" fill="none" stroke="rgba(52,211,153,0.95)" strokeWidth="0.6" />
          <circle cx="50" cy="52" r="2.2" fill="none" stroke="rgba(56,189,248,0.95)" strokeWidth="0.6" />
          <circle cx="50" cy="88" r="2.2" fill="none" stroke="rgba(255,255,255,0.9)" strokeWidth="0.6" />
        </>
      )}

      {mode === 'back' && (
        <>
          <line x1="22" y1="26" x2="78" y2="26" stroke="rgba(52,211,153,0.9)" strokeWidth="0.6" />
          <line x1="24" y1="52" x2="76" y2="52" stroke="rgba(251,191,36,0.9)" strokeWidth="0.6" />
          <rect x="34" y="26" width="32" height="16" rx="3" fill="none" stroke="rgba(255,255,255,0.7)" strokeWidth="0.5" strokeDasharray="2 2" />
        </>
      )}

      {mode === 'squat' && (
        <>
          <line x1="12" y1="58" x2="88" y2="58" stroke="rgba(251,191,36,0.9)" strokeWidth="0.7" strokeDasharray="3 2" />
          <line x1="12" y1="78" x2="88" y2="78" stroke="rgba(52,211,153,0.9)" strokeWidth="0.6" />
        </>
      )}
    </svg>
  );
}

export function LiveCameraCapture({
  open,
  initialMode,
  onClose,
  onCapture,
}: {
  open: boolean;
  initialMode: PoseGuideMode;
  onClose: () => void;
  onCapture: (file: File, mode: PoseGuideMode) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [mode, setMode] = useState<PoseGuideMode>(initialMode);
  const [facing, setFacing] = useState<'environment' | 'user'>('environment');
  const [camErr, setCamErr] = useState<string | null>(null);

  useEffect(() => {
    if (open) setMode(initialMode);
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  useEffect(() => {
    if (!open) return;
    let active = true;
    setCamErr(null);

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        setCamErr('このブラウザではライブカメラを利用できません。ファイル選択をご利用ください。');
        return;
      }
      try {
        streamRef.current?.getTracks().forEach((t) => t.stop());
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: facing, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        if (!active) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
      } catch {
        setCamErr('カメラを起動できませんでした。カメラの許可を確認するか、ファイル選択をご利用ください。');
      }
    }

    void start();
    return () => {
      active = false;
      streamRef.current?.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    };
  }, [open, facing]);

  function capture() {
    const video = videoRef.current;
    if (!video || video.videoWidth === 0 || video.videoHeight === 0) return;
    const canvas = document.createElement('canvas');
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    canvas.toBlob(
      (blob) => {
        if (!blob) return;
        const file = new File([blob], `posture-${mode}-${Date.now()}.jpg`, { type: 'image/jpeg' });
        onCapture(file, mode);
        onClose();
      },
      'image/jpeg',
      0.9,
    );
  }

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="ライブカメラ姿勢撮影"
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/80 p-3 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl space-y-3 rounded-3xl bg-white p-4 shadow-2xl"
      >
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-black text-slate-900">ガイド付きカメラ撮影（Alignment）</h2>
          <button
            type="button"
            aria-label="閉じる"
            onClick={onClose}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-slate-100 text-slate-900"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* ガイドモード選択 */}
        <div className="flex flex-wrap gap-1.5">
          {POSE_GUIDE_MODES.map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`min-h-10 rounded-full px-3.5 py-1.5 text-xs font-extrabold ${
                mode === m ? 'bg-slate-900 text-white' : 'bg-slate-100 text-slate-800'
              }`}
            >
              {POSE_GUIDE_META[m].label}
            </button>
          ))}
        </div>

        <p className="text-xs font-bold text-slate-700">{POSE_GUIDE_META[mode].hint}</p>

        <div className="relative overflow-hidden rounded-2xl bg-slate-900 aspect-[3/4] sm:aspect-[4/3]">
          {camErr ? (
            <div className="flex h-full items-center justify-center p-6 text-center text-sm font-bold text-white">
              {camErr}
            </div>
          ) : (
            <>
              <video ref={videoRef} playsInline muted className="h-full w-full object-cover" />
              <PoseOverlay mode={mode} />
            </>
          )}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <Btn
            type="button"
            variant="secondary"
            onClick={() => setFacing((f) => (f === 'environment' ? 'user' : 'environment'))}
          >
            <RefreshCw className="h-4 w-4" />
            カメラ切替
          </Btn>
          <Btn type="button" disabled={Boolean(camErr)} onClick={capture}>
            <Camera className="h-4 w-4" />
            この姿勢で撮影する
          </Btn>
        </div>
      </div>
    </div>
  );
}
