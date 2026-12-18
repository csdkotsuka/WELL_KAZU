import { CHEER_STAMP_META, CHEER_STAMPS, type CheerStamp } from '../../../shared/constants';
import type { FeedPost } from '../../../shared/types';
import { Modal } from '../ui';

export function StampPickerModal({
  post,
  busy,
  onClose,
  onToggle,
}: {
  post: FeedPost | null;
  busy: boolean;
  onClose: () => void;
  onToggle: (post: FeedPost, stamp: CheerStamp) => void;
}) {
  if (!post) return null;

  return (
    <Modal open={Boolean(post)} title={`${post.nickname} さんへ応援を送る`} onClose={onClose}>
      <div className="mt-4 space-y-4 text-left">
        <p className="text-base font-bold text-slate-700">
          送りたい応援をタップしてください（もう一度押すと取り消せます）。
        </p>

        <div className="grid grid-cols-2 gap-3">
          {CHEER_STAMPS.map((st) => {
            const meta = CHEER_STAMP_META[st];
            const active = post.myCheers.includes(st);
            const count = post.cheers[st] ?? 0;
            return (
              <button
                key={st}
                type="button"
                disabled={busy}
                aria-pressed={active}
                onClick={() => onToggle(post, st)}
                className={`flex min-h-20 flex-col items-center justify-center gap-1 rounded-2xl border-2 px-3 py-3 transition active:scale-[0.98] disabled:opacity-50 ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white shadow-sm'
                    : 'border-slate-300 bg-slate-50 text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span className="text-3xl leading-none" aria-hidden="true">
                  {meta.emoji}
                </span>
                <span className="text-base font-black">
                  {meta.label}
                  {count > 0 ? ` (${count})` : ''}
                </span>
              </button>
            );
          })}
        </div>

        {post.cheerUsers.length > 0 && (
          <p className="rounded-2xl bg-slate-100 px-3.5 py-2.5 text-sm font-bold text-slate-700">
            応援している仲間：{post.cheerUsers.join('・')}
          </p>
        )}
      </div>
    </Modal>
  );
}
