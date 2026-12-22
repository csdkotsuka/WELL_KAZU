import { ImagePlus, Trash2 } from 'lucide-react';
import { EVENT_STATUS_LABEL, TIME_OPTIONS_10MIN } from '../../shared/constants';
import type { EventStatus } from '../../shared/types';
import { api } from '../lib/api';
import { resizeImageToJpeg } from '../lib/image';
import { Modal } from './ui';

const STATUS_STYLE: Record<EventStatus, string> = {
  scheduled: 'bg-sky-100 text-sky-950',
  ongoing: 'bg-emerald-100 text-emerald-950 border border-emerald-400',
  completed: 'bg-slate-200 text-slate-800',
  cancelled: 'bg-rose-100 text-rose-900',
};

export function EventStatusBadge({ status }: { status: EventStatus }) {
  return (
    <span className={`inline-block rounded-full px-3.5 py-1 text-sm font-extrabold ${STATUS_STYLE[status]}`}>
      {EVENT_STATUS_LABEL[status]}
    </span>
  );
}

export function TimeSelect10Min({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <div className="min-w-0">
      <label htmlFor={id} className="mb-1 block text-xs font-extrabold text-slate-800">
        {label}
      </label>
      <select
        id={id}
        required
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
      >
        {TIME_OPTIONS_10MIN.map((t) => (
          <option key={t} value={t}>
            {t}
          </option>
        ))}
      </select>
    </div>
  );
}

export function VenueInputField({
  id,
  value,
  onChange,
  pastVenues,
  address,
  onAddressChange,
}: {
  id: string;
  value: string;
  onChange: (next: string) => void;
  pastVenues: string[];
  address?: string;
  onAddressChange?: (next: string) => void;
}) {
  const uniqueVenues = Array.from(new Set(pastVenues.map((v) => v.trim()).filter(Boolean)));
  const isKnown = uniqueVenues.includes(value.trim());
  const selectVal = uniqueVenues.length > 0 && isKnown ? value.trim() : '__custom__';

  return (
    <div className="min-w-0 space-y-2.5">
      <div className="min-w-0 space-y-1.5">
        <label htmlFor={uniqueVenues.length > 0 ? `${id}-select` : id} className="block text-xs font-extrabold text-slate-800">
          会場
        </label>
        {uniqueVenues.length > 0 && (
          <select
            id={`${id}-select`}
            value={selectVal}
            onChange={(e) => {
              const v = e.target.value;
              if (v === '__custom__') {
                onChange('');
              } else {
                onChange(v);
              }
            }}
            className="min-h-12 w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
          >
            {uniqueVenues.map((v) => (
              <option key={v} value={v}>
                {v}
              </option>
            ))}
            <option value="__custom__">＋ 新規会場を入力する</option>
          </select>
        )}
        {(uniqueVenues.length === 0 || selectVal === '__custom__') && (
          <input
            id={id}
            value={value}
            onChange={(e) => onChange(e.target.value)}
            placeholder="例: 松山市 みどり公民館 2F ホール"
            className="min-h-12 w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
          />
        )}
      </div>

      {onAddressChange && (
        <div className="min-w-0 space-y-1.5">
          <label htmlFor={`${id}-addr`} className="block text-xs font-extrabold text-slate-800">
            住所（Google マップ ルート案内用・任意）
          </label>
          <input
            id={`${id}-addr`}
            value={address ?? ''}
            onChange={(e) => onAddressChange(e.target.value)}
            placeholder="例: 愛媛県松山市○○町1-2-3"
            className="min-h-12 w-full min-w-0 rounded-2xl border border-slate-300 bg-white px-3 py-2.5 text-base font-bold text-slate-900"
          />
        </div>
      )}
    </div>
  );
}

export function FlyerImagePicker({
  previewUrl,
  onSelectFile,
  onRemove,
  label = 'フライヤー画像（任意）',
}: {
  previewUrl: string | null;
  onSelectFile: (file: File) => void;
  onRemove: () => void;
  label?: string;
}) {
  return (
    <div className="space-y-2">
      <p className="text-xs font-extrabold text-slate-800">{label}</p>
      {previewUrl ? (
        <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
          <img src={previewUrl} alt="イベントフライヤー" className="max-h-56 w-full object-contain" />
          <button
            type="button"
            onClick={onRemove}
            aria-label="フライヤーを削除"
            className="absolute top-2 right-2 inline-flex items-center gap-1 rounded-xl bg-rose-600/95 px-2.5 py-1.5 text-xs font-extrabold text-white shadow"
          >
            <Trash2 className="h-3.5 w-3.5" />
            削除
          </button>
        </div>
      ) : (
        <label className="flex min-h-14 cursor-pointer items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/80 px-4 py-3 text-sm font-extrabold text-slate-800 hover:border-orange-600 hover:bg-orange-50/40">
          <ImagePlus className="h-5 w-5 text-sky-700" />
          <span>フライヤー写真を選ぶ</span>
          <input
            type="file"
            accept="image/*"
            className="sr-only"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) onSelectFile(f);
              e.target.value = '';
            }}
          />
        </label>
      )}
    </div>
  );
}

export async function uploadEventFlyer(eventId: string, file: File): Promise<void> {
  const blob = await resizeImageToJpeg(file, 1200);
  const dataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('画像の変換に失敗しました'));
    };
    reader.onerror = () => reject(new Error('画像の読み込みに失敗しました'));
    reader.readAsDataURL(blob);
  });
  const base64 = dataUrl.includes(',') ? dataUrl.split(',')[1] ?? '' : dataUrl;
  await api.put(`/events/${eventId}/flyer`, { mime: 'image/jpeg', dataBase64: base64 });
}

export function FlyerModal({
  open,
  title,
  imageUrl,
  onClose,
}: {
  open: boolean;
  title: string;
  imageUrl: string | null;
  onClose: () => void;
}) {
  return (
    <Modal open={open} title={title} onClose={onClose}>
      {imageUrl && (
        <div className="mt-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
          <img src={imageUrl} alt={`${title} フライヤー`} className="max-h-[70vh] w-full object-contain" />
        </div>
      )}
    </Modal>
  );
}
