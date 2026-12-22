export function formatDateTimeJst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

export function formatDateJst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    year: 'numeric',
    month: 'numeric',
    day: 'numeric',
  }).format(d);
}

export function formatTimeJst(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat('ja-JP', {
    timeZone: 'Asia/Tokyo',
    hour: '2-digit',
    minute: '2-digit',
  }).format(d);
}

const PUBLIC_ORIGIN = 'https://well-kazu.inteve-cloud.com';

export function absUrl(path: string): string {
  return `${PUBLIC_ORIGIN}${path}`;
}

export function formatRelativeTimeJa(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const diffMs = Date.now() - d.getTime();
  const diffMin = Math.floor(diffMs / 60_000);
  if (diffMin < 1) return 'たった今';
  if (diffMin < 60) return `${diffMin}分前`;
  const diffHours = Math.floor(diffMin / 60);
  if (diffHours < 24) return `${diffHours}時間前`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 30) return `${diffDays}日前`;
  return formatDateJst(iso);
}

/** 顧客（会員）側での表示名：ニックネーム優先 */
export function memberDisplayName(name: string | null | undefined, nickname: string | null | undefined): string {
  const nick = nickname?.trim();
  if (nick) return nick;
  return name?.trim() || 'ゲスト';
}

/** 管理者側での表示名：ニックネーム（フルネーム） */
export function adminMemberDisplayName(name: string | null | undefined, nickname: string | null | undefined): string {
  const full = name?.trim() || '未設定';
  const nick = nickname?.trim();
  if (nick && nick !== full) return `${nick}（${full}）`;
  return full;
}
