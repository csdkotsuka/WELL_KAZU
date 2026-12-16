import { Calendar, ClipboardList, Dumbbell, HeartHandshake, Home, LogOut, Sparkles, User, Users } from 'lucide-react';
import { Link, NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../lib/authContext';

export function TherapistLayout() {
  const { me, logout } = useAuth();
  const navItems = [
    { to: '/t', label: 'ホーム', icon: Home, end: true },
    { to: '/t/events', label: 'イベント', icon: Calendar, end: false },
    { to: '/t/members', label: '参加者', icon: Users, end: false },
    { to: '/t/exercises', label: '体操一覧', icon: Dumbbell, end: false },
  ];

  return (
    <div className="min-h-dvh pb-16">
      <header className="no-print sticky top-0 z-30 border-b border-white/70 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3">
          <Link to="/t" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-lg font-black text-white">
              W
            </span>
            <div>
              <span className="block text-base font-black text-slate-900">WellnessLink</span>
              <span className="block text-xs font-bold text-slate-600">セラピスト管理</span>
            </div>
          </Link>

          <nav aria-label="メインメニュー" className="hidden items-center gap-1.5 md:flex">
            {navItems.map((it) => {
              const Icon = it.icon;
              return (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.end}
                  className={({ isActive }) =>
                    `inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2 text-sm font-extrabold transition ${
                      isActive ? 'bg-slate-900 text-white' : 'text-slate-800 hover:bg-white/80'
                    }`
                  }
                >
                  <Icon className="h-4 w-4" />
                  <span>{it.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            <span className="hidden text-sm font-bold text-slate-700 sm:inline">{me?.name}</span>
            <button
              type="button"
              onClick={() => void logout()}
              aria-label="ログアウト"
              className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl border border-slate-300 bg-white/85 px-3.5 py-2 text-sm font-extrabold text-slate-800 hover:bg-white"
            >
              <LogOut className="h-4 w-4" />
              <span className="hidden sm:inline">ログアウト</span>
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl px-4 py-6">
        <Outlet />
      </main>

      {/* モバイル用下部ナビ */}
      <nav
        aria-label="モバイルメニュー"
        className="no-print liquid-glass-bar fixed inset-x-3 bottom-3 z-40 flex items-center justify-around rounded-3xl p-1.5 md:hidden"
      >
        {navItems.map((it) => {
          const Icon = it.icon;
          return (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                `flex min-h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 text-xs font-extrabold ${
                  isActive ? 'bg-slate-900 text-white' : 'text-slate-700'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{it.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}

export function MemberLayout() {
  const { me } = useAuth();
  const tabs = [
    { to: '/m', label: '今日', icon: ClipboardList, end: true },
    { to: '/m/events', label: '予約', icon: Calendar, end: false },
    { to: '/m/community', label: '仲間', icon: HeartHandshake, end: false },
    { to: '/m/posture', label: '姿勢', icon: Sparkles, end: false },
    { to: '/m/me', label: '設定', icon: User, end: false },
  ];

  return (
    <div className="min-h-dvh pb-28">
      <header className="no-print border-b border-white/70 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-3">
          <Link to="/m" className="flex items-center gap-2.5">
            <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-lg font-black text-white">
              W
            </span>
            <div>
              <span className="block text-base font-black text-slate-900">WellnessLink</span>
              <span className="block text-xs font-bold text-slate-700">
                {me?.name} さん {me?.memberCode ? `（ID: ${me.memberCode}）` : ''}
              </span>
            </div>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-2xl px-4 py-5">
        <Outlet />
      </main>

      <nav
        aria-label="参加者メニュー"
        className="no-print liquid-glass-bar fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-2xl items-center justify-around rounded-3xl p-1.5"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-xs font-extrabold ${
                  isActive ? 'bg-slate-900 text-white' : 'text-slate-800'
                }`
              }
            >
              <Icon className="h-5 w-5" />
              <span>{t.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
