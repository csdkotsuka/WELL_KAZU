import { Send } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { ApiClientError, api } from '../lib/api';
import { Btn, ErrorBanner, Modal } from './ui';

interface NotifySummary {
  email: { sent: number; mock: number; failed: number; skipped: number };
  line: { sent: number; mock: number; failed: number; skipped: number };
}

export function SendMessageModal({
  open,
  onClose,
  memberIds,
  recipientLabel,
  defaultSubject = '【WELL_KAZU】お知らせ',
}: {
  open: boolean;
  onClose: () => void;
  memberIds: string[];
  recipientLabel: string;
  defaultSubject?: string;
}) {
  const [useEmail, setUseEmail] = useState(true);
  const [useLine, setUseLine] = useState(true);
  const [subject, setSubject] = useState(defaultSubject);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [result, setResult] = useState<string | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const channels: ('email' | 'line')[] = [];
    if (useEmail) channels.push('email');
    if (useLine) channels.push('line');
    if (channels.length === 0) {
      setErr('送信方法を1つ以上選択してください');
      return;
    }

    setErr(null);
    setResult(null);
    setBusy(true);
    try {
      const sum = await api.post<NotifySummary>('/notifications/send', {
        memberIds,
        channels,
        subject: subject.trim(),
        message: message.trim(),
      });
      const parts: string[] = [];
      if (useEmail) {
        parts.push(
          `メール: 送信${sum.email.sent} / モック${sum.email.mock} / スキップ${sum.email.skipped} / 失敗${sum.email.failed}`,
        );
      }
      if (useLine) {
        parts.push(
          `公式LINE: 送信${sum.line.sent} / モック${sum.line.mock} / スキップ${sum.line.skipped} / 失敗${sum.line.failed}`,
        );
      }
      setResult(parts.join(' ／ '));
      setMessage('');
    } catch (ex) {
      setErr(ex instanceof ApiClientError ? ex.message : '送信に失敗しました');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal open={open} title={`連絡を送る（${recipientLabel}）`} onClose={onClose}>
      <form onSubmit={(e) => void onSubmit(e)} className="mt-4 space-y-3 text-left">
        <ErrorBanner message={err} />
        {result && (
          <div className="rounded-2xl bg-emerald-50 p-3 text-sm font-bold text-emerald-950" aria-live="polite">
            送信処理が完了しました（{result}）
          </div>
        )}

        <div className="flex flex-wrap gap-4">
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-bold text-slate-900">
            <input
              type="checkbox"
              checked={useEmail}
              onChange={(e) => setUseEmail(e.target.checked)}
              className="h-5 w-5 accent-slate-900"
            />
            メール（Resend）
          </label>
          <label className="flex min-h-11 cursor-pointer items-center gap-2 text-base font-bold text-slate-900">
            <input
              type="checkbox"
              checked={useLine}
              onChange={(e) => setUseLine(e.target.checked)}
              className="h-5 w-5 accent-slate-900"
            />
            公式LINE
          </label>
        </div>

        <div>
          <label htmlFor="notify-subject" className="mb-1 block text-sm font-extrabold text-slate-800">
            件名（メール用）
          </label>
          <input
            id="notify-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="notify-message" className="mb-1 block text-sm font-extrabold text-slate-800">
            メッセージ本文
          </label>
          <textarea
            id="notify-message"
            required
            rows={5}
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder="例：次回の教室の日時変更についてご案内します。"
            className="w-full rounded-2xl border border-slate-300 bg-white px-4 py-2.5 text-base font-bold text-slate-900"
          />
        </div>

        <div className="flex gap-2 pt-1">
          <Btn type="button" variant="secondary" onClick={onClose} className="flex-1">
            閉じる
          </Btn>
          <Btn type="submit" disabled={busy || memberIds.length === 0} className="flex-1">
            <Send className="h-4 w-4" />
            {busy ? '送信中…' : '送信する'}
          </Btn>
        </div>
      </form>
    </Modal>
  );
}
