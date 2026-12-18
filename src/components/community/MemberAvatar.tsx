const AVATAR_COLORS = [
  'bg-sky-200 text-sky-950 border-sky-300',
  'bg-emerald-200 text-emerald-950 border-emerald-300',
  'bg-amber-200 text-amber-950 border-amber-300',
  'bg-violet-200 text-violet-950 border-violet-300',
  'bg-rose-200 text-rose-950 border-rose-300',
  'bg-teal-200 text-teal-950 border-teal-300',
] as const;

function colorIndex(seed: string): number {
  let sum = 0;
  for (let i = 0; i < seed.length; i += 1) {
    sum = (sum + seed.charCodeAt(i) * (i + 1)) % AVATAR_COLORS.length;
  }
  return sum;
}

export function MemberAvatar({
  name,
  seed,
  size = 'md',
}: {
  name: string;
  seed: string;
  size?: 'sm' | 'md';
}) {
  const initial = name.trim().charAt(0) || 'な';
  const color = AVATAR_COLORS[colorIndex(seed)] ?? AVATAR_COLORS[0];
  const sz = size === 'sm' ? 'h-9 w-9 text-base' : 'h-12 w-12 text-xl';
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full border-2 font-black ${color} ${sz}`}
    >
      {initial}
    </span>
  );
}
