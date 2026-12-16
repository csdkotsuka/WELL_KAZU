import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { findRiskTag, type RiskTagCode } from '../../shared/constants';

export function GlassCard({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <section className={`liquid-glass rounded-3xl p-5 ${className}`}>{children}</section>;
}

const TAG_STYLE: Record<string, string> = {
  amber: 'bg-amber-100 text-amber-950 border-amber-400',
  orange: 'bg-orange-100 text-orange-950 border-orange-400',
  rose: 'bg-rose-100 text-rose-950 border-rose-400',
  violet: 'bg-violet-100 text-violet-950 border-violet-400',
  sky: 'bg-sky-100 text-sky-950 border-sky-400',
  teal: 'bg-teal-100 text-teal-950 border-teal-400',
};

export function RiskTagBadge({ code, size = 'md' }: { code: RiskTagCode; size?: 'sm' | 'md' }) {
  const def = findRiskTag(code);
  if (!def) return null;
  const cls = TAG_STYLE[def.color] ?? 'bg-slate-100 text-slate-900 border-slate-300';
  const sz = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-sm';
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border font-extrabold ${cls} ${sz}`}>
      <span aria-hidden="true">{def.icon}</span>
      <span>{def.label}</span>
    </span>
  );
}

interface BtnProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: 'primary' | 'secondary' | 'danger';
  senior?: boolean;
}

export function Btn({ variant = 'primary', senior = false, className = '', children, ...rest }: BtnProps) {
  const base =
    'inline-flex items-center justify-center gap-2 rounded-2xl font-extrabold transition active:scale-[0.98] disabled:opacity-50 disabled:pointer-events-none';
  const height = senior ? 'min-h-16 px-6 py-4 text-lg' : 'min-h-12 px-4 py-2.5 text-sm';
  const style =
    variant === 'primary'
      ? 'bg-slate-900 text-white hover:bg-slate-800 shadow-sm'
      : variant === 'danger'
        ? 'bg-rose-700 text-white hover:bg-rose-800 shadow-sm'
        : 'bg-white/90 text-slate-900 border border-slate-300 hover:bg-white';
  return (
    <button className={`${base} ${height} ${style} ${className}`} {...rest}>
      {children}
    </button>
  );
}

export function PageHeader({
  title,
  subtitle,
  action,
  backTo,
}: {
  title: string;
  subtitle?: string;
  action?: ReactNode;
  backTo?: ReactNode;
}) {
  return (
    <header className="mb-5 flex flex-wrap items-center justify-between gap-3">
      <div className="space-y-1">
        {backTo}
        <h1 className="text-2xl font-black tracking-tight text-slate-900">{title}</h1>
        {subtitle && <p className="text-sm font-bold text-slate-700">{subtitle}</p>}
      </div>
      {action && <div className="flex items-center gap-2">{action}</div>}
    </header>
  );
}

export function ErrorBanner({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      aria-live="polite"
      className="mb-4 rounded-2xl border-2 border-rose-400 bg-rose-50 px-4 py-3 text-base font-bold text-rose-900"
    >
      {message}
    </div>
  );
}

export function LoadingCard({ label = '読み込み中…' }: { label?: string }) {
  return (
    <GlassCard className="p-8 text-center">
      <p className="text-base font-extrabold text-slate-700">{label}</p>
    </GlassCard>
  );
}
