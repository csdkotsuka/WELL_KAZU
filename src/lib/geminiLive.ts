import { z } from 'zod';
import { ApiClientError, api } from './api';

export type LiveTranscribeStatus = 'idle' | 'connecting' | 'listening' | 'stopping';

interface LiveTokenResponse {
  token: string;
  model: string;
  wsUrl: string;
}

const serverMessageSchema = z.object({
  serverContent: z
    .object({
      interimInputTranscription: z
        .object({ text: z.string().optional() })
        .optional(),
      inputTranscription: z
        .object({ text: z.string().optional() })
        .optional(),
    })
    .optional(),
});

export interface LiveTranscribeCallbacks {
  onStatus: (status: LiveTranscribeStatus) => void;
  onInterim: (text: string) => void;
  onFinal: (text: string) => void;
  onError: (message: string) => void;
}

export interface LiveTranscribeSession {
  stop: () => void;
}

const TARGET_SAMPLE_RATE = 16000;

function downsampleToInt16(input: Float32Array, inputSampleRate: number): Int16Array {
  if (inputSampleRate === TARGET_SAMPLE_RATE) {
    const out = new Int16Array(input.length);
    for (let i = 0; i < input.length; i += 1) {
      const s = Math.max(-1, Math.min(1, input[i] ?? 0));
      out[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
    }
    return out;
  }
  const ratio = inputSampleRate / TARGET_SAMPLE_RATE;
  const newLength = Math.max(1, Math.round(input.length / ratio));
  const out = new Int16Array(newLength);
  for (let i = 0; i < newLength; i += 1) {
    const srcPos = i * ratio;
    const idx = Math.floor(srcPos);
    const frac = srcPos - idx;
    const s0 = input[idx] ?? 0;
    const s1 = input[idx + 1] ?? s0;
    const sample = Math.max(-1, Math.min(1, s0 + (s1 - s0) * frac));
    out[i] = sample < 0 ? sample * 0x8000 : sample * 0x7fff;
  }
  return out;
}

function int16ToBase64(samples: Int16Array): string {
  const bytes = new Uint8Array(samples.buffer, samples.byteOffset, samples.byteLength);
  let binary = '';
  const chunkSize = 0x8000;
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const slice = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...slice);
  }
  return btoa(binary);
}

export async function startGeminiLiveTranscription(
  callbacks: LiveTranscribeCallbacks,
): Promise<LiveTranscribeSession> {
  callbacks.onStatus('connecting');

  let tokenRes: LiveTokenResponse;
  try {
    tokenRes = await api.post<LiveTokenResponse>('/ai/live-token');
  } catch (ex) {
    const msg = ex instanceof ApiClientError ? ex.message : '音声入力トークンの取得に失敗しました';
    callbacks.onStatus('idle');
    callbacks.onError(msg);
    throw ex;
  }

  let stream: MediaStream;
  try {
    if (!navigator.mediaDevices?.getUserMedia) {
      throw new Error('このブラウザではマイクを利用できません');
    }
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true,
      },
    });
  } catch (ex) {
    callbacks.onStatus('idle');
    const msg =
      ex instanceof Error
        ? `マイクの利用が許可されていません: ${ex.message}`
        : 'マイクの利用が許可されていません';
    callbacks.onError(msg);
    throw ex;
  }

  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AudioCtx) {
    stream.getTracks().forEach((t) => t.stop());
    callbacks.onStatus('idle');
    const msg = 'このブラウザは音声処理に対応していません';
    callbacks.onError(msg);
    throw new Error(msg);
  }

  const audioCtx = new AudioCtx();
  if (audioCtx.state === 'suspended') {
    await audioCtx.resume().catch(() => undefined);
  }

  let closed = false;
  let setupReady = false;
  const ws = new WebSocket(`${tokenRes.wsUrl}?access_token=${encodeURIComponent(tokenRes.token)}`);

  const source = audioCtx.createMediaStreamSource(stream);
  const processor = audioCtx.createScriptProcessor(4096, 1, 1);
  // 無音GainでiOS Safariでもonaudioprocessを確実に発火させる
  const muteGain = audioCtx.createGain();
  muteGain.gain.value = 0;

  function cleanupAudio() {
    processor.onaudioprocess = null;
    try {
      source.disconnect();
      processor.disconnect();
      muteGain.disconnect();
    } catch {
      // ignore disconnect errors
    }
    stream.getTracks().forEach((t) => t.stop());
    void audioCtx.close().catch(() => undefined);
  }

  function stop() {
    if (closed) return;
    closed = true;
    callbacks.onStatus('stopping');
    cleanupAudio();
    if (ws.readyState === WebSocket.OPEN) {
      try {
        ws.send(JSON.stringify({ realtimeInput: { audioStreamEnd: true } }));
      } catch {
        // ignore send errors on close
      }
      // 最後の発話の確定文字起こしを少し待ってから切断
      window.setTimeout(() => {
        try {
          ws.close();
        } catch {
          // ignore
        }
        callbacks.onInterim('');
        callbacks.onStatus('idle');
      }, 450);
    } else {
      try {
        ws.close();
      } catch {
        // ignore
      }
      callbacks.onInterim('');
      callbacks.onStatus('idle');
    }
  }

  processor.onaudioprocess = (event: AudioProcessingEvent) => {
    if (closed || !setupReady || ws.readyState !== WebSocket.OPEN) return;
    const inputData = event.inputBuffer.getChannelData(0);
    const pcm16 = downsampleToInt16(inputData, audioCtx.sampleRate);
    const base64 = int16ToBase64(pcm16);
    ws.send(
      JSON.stringify({
        realtimeInput: {
          audio: {
            data: base64,
            mimeType: `audio/pcm;rate=${TARGET_SAMPLE_RATE}`,
          },
        },
      }),
    );
  };

  ws.onopen = () => {
    ws.send(
      JSON.stringify({
        setup: {
          model: `models/${tokenRes.model}`,
          generationConfig: {
            responseModalities: ['TEXT'],
          },
          inputAudioTranscription: {
            languageCodes: ['ja-JP'],
          },
        },
      }),
    );
    setupReady = true;
    source.connect(processor);
    processor.connect(muteGain);
    muteGain.connect(audioCtx.destination);
    callbacks.onStatus('listening');
  };

  ws.onmessage = async (event: MessageEvent<unknown>) => {
    try {
      const rawText =
        typeof event.data === 'string'
          ? event.data
          : event.data instanceof Blob
            ? await event.data.text()
            : '';
      if (!rawText) return;
      const parsedJson: unknown = JSON.parse(rawText);
      const parsed = serverMessageSchema.safeParse(parsedJson);
      if (!parsed.success) return;
      const sc = parsed.data.serverContent;
      if (!sc) return;
      if (sc.interimInputTranscription?.text !== undefined) {
        callbacks.onInterim(sc.interimInputTranscription.text);
      }
      if (sc.inputTranscription?.text) {
        callbacks.onInterim('');
        callbacks.onFinal(sc.inputTranscription.text);
      }
    } catch {
      // 不正なフレームは無視して継続
    }
  };

  ws.onerror = () => {
    if (closed) return;
    callbacks.onError('Gemini Live API との通信でエラーが発生しました');
  };

  ws.onclose = (ev: CloseEvent) => {
    cleanupAudio();
    callbacks.onInterim('');
    callbacks.onStatus('idle');
    if (!closed && ev.code !== 1000) {
      closed = true;
      callbacks.onError(`音声入力接続が終了しました（コード: ${ev.code}）`);
    }
  };

  return { stop };
}
