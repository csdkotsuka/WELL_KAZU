import {
  Calendar,
  ClipboardList,
  Dumbbell,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Sparkles,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/authContext';
import { refreshPwaApp } from '../lib/pwa';

export function TherapistLayout() {
  const { me, refresh, logout } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);

  async function onRefreshApp() {
    setUpdating(true);
    await refreshPwaApp();
  }

  const mainNav = [
    { to: '/t', label: '管理者', icon: LayoutDashboard, end: true },
    { to: '/t/events', label: 'イベント', icon: Calendar, end: false },
    { to: '/t/personal', label: 'パーソナル', icon: UserCheck, end: false },
    { to: '/t/members', label: '顧客', icon: Users, end: false },
  ];

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-dvh pb-28">
      <header className="no-print sticky top-0 z-30 border-b border-white/70 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="メニューを開く"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white/85 text-slate-900 hover:bg-white"
            >
              <Menu className="h-6 w-6" />
            </button>

            <Link to="/t" className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-lg font-black text-white">
                W
              </span>
              <div>
                <span className="block text-base font-black text-slate-900">WELL_KAZU</span>
                <span className="block text-xs font-bold text-slate-700">理学療法士サポート</span>
              </div>
            </Link>
          </div>

          <nav aria-label="メインメニュー" className="hidden items-center gap-1.5 md:flex">
            {mainNav.map((it) => {
              const Icon = it.icon;
              return (
                <NavLink
                  key={it.to}
                  to={it.to}
                  end={it.end}
                  className={({ isActive }) =>
                    `inline-flex min-h-12 items-center gap-2 rounded-2xl px-4 py-2 text-base font-extrabold transition ${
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
            <span className="hidden text-sm font-bold text-slate-700 lg:inline">{me?.name}</span>
            <button
              type="button"
              onClick={() => void onRefreshApp()}
              disabled={updating}
              aria-label="アプリを更新"
              title="最新のアプリ・データに更新"
              className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl border border-slate-300 bg-white/85 px-3 py-2 text-sm font-extrabold text-slate-800 hover:bg-white disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">{updating ? '更新中…' : '更新'}</span>
            </button>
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

      {/* 左上ハンバーガーメニュー（ドロワー） */}
      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="ナビゲーションメニュー"
          onClick={() => setMenuOpen(false)}
          className="no-print fixed inset-0 z-50 flex bg-slate-900/45 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-72 max-w-[85vw] flex-col justify-between bg-white/95 p-5 shadow-2xl backdrop-blur-xl"
          >
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-lg font-black text-slate-900">メニュー</span>
                <button
                  type="button"
                  aria-label="メニューを閉じる"
                  onClick={() => setMenuOpen(false)}
                  className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-900"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>

              <nav className="space-y-2">
                {[...mainNav, { to: '/t/exercises', label: '体操一覧', icon: Dumbbell, end: false }].map((it) => {
                  const Icon = it.icon;
                  return (
                    <NavLink
                      key={it.to}
                      to={it.to}
                      end={it.end}
                      onClick={() => setMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex min-h-13 items-center gap-3 rounded-2xl px-4 py-2.5 text-base font-extrabold transition ${
                          isActive ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-900 hover:bg-slate-100'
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

            <div className="space-y-2.5 border-t border-slate-200 pt-4">
              <p className="text-sm font-bold text-slate-700">ログイン中：{me?.name}</p>
              <button
                type="button"
                onClick={() => void onRefreshApp()}
                disabled={updating}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 text-base font-extrabold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-5 w-5 ${updating ? 'animate-spin' : ''}`} />
                {updating ? '更新中…' : 'アプリを更新'}
              </button>
              <button
                type="button"
                onClick={() => void logout()}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-white text-base font-extrabold text-slate-900"
              >
                <LogOut className="h-5 w-5" />
                ログアウト
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-7xl px-4 py-6">
        <Outlet />
      </main>

      {/* フッタ固定の透過下部ナビ */}
      <nav
        aria-label="下部メニュー"
        className="no-print liquid-glass-bar fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center justify-around rounded-3xl p-1.5"
      >
        {mainNav.map((it) => {
          const Icon = it.icon;
          return (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 text-sm font-extrabold transition ${
                  isActive ? 'bg-slate-900/90 text-white' : 'text-slate-900 hover:bg-white/60'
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
  const { me, refresh } = useAuth();
  const { pathname } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    void refresh();
  }, [pathname, refresh]);

  async function onRefreshApp() {
    setUpdating(true);
    await refreshPwaApp();
  }

  const tabs = [
    { to: '/m', label: '今日', icon: ClipboardList, end: true },
    { to: '/m/events', label: '予約', icon: Calendar, end: false },
    { to: '/m/community', label: '仲間', icon: HeartHandshake, end: false },
    { to: '/m/posture', label: '姿勢', icon: Sparkles, end: false },
    { to: '/m/me', label: '設定', icon: User, end: false },
  ];

  useEffect(() => {
    if (!menuOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [menuOpen]);

  return (
    <div className="min-h-dvh pb-28">
      <header className="no-print sticky top-0 z-30 border-b border-white/70 bg-white/75 backdrop-blur-xl">
        <div className="mx-auto flex max-w-2xl items-center justify-between px-4 py-2.5">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label="メニューを開く"
              aria-expanded={menuOpen}
              onClick={() => setMenuOpen(true)}
              className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white/85 text-slate-900"
            >
              <Menu className="h-6 w-6" />
            </button>
            <Link to="/m" className="flex items-center gap-2.5">
              <span className="flex h-10 w-10 items-center justify-center rounded-2xl bg-slate-900 text-lg font-black text-white">
                W
              </span>
              <div>
                <span className="block text-base font-black text-slate-900">WELL_KAZU</span>
                <span className="block text-xs font-bold text-slate-700">
                  {me?.name} さん {me?.memberCode ? `（${me.memberCode}）` : ''}
                </span>
              </div>
            </Link>
          </div>
          <button
            type="button"
            onClick={() => void onRefreshApp()}
            disabled={updating}
            aria-label="アプリを更新"
            title="最新の状態に更新"
            className="inline-flex min-h-12 items-center gap-1.5 rounded-2xl border border-slate-300 bg-white/85 px-3 py-2 text-sm font-extrabold text-slate-900 hover:bg-white disabled:opacity-60"
          >
            <RefreshCw className={`h-4 w-4 ${updating ? 'animate-spin' : ''}`} />
            <span>{updating ? '更新中' : '更新'}</span>
          </button>
        </div>
      </header>

      {menuOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="参加者メニュー"
          onClick={() => setMenuOpen(false)}
          className="no-print fixed inset-0 z-50 flex bg-slate-900/45 backdrop-blur-xs"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex h-full w-72 max-w-[85vw] flex-col justify-between bg-white/95 p-5 shadow-2xl backdrop-blur-xl"
          >
            <div>
              <div className="mb-4 flex items-center justify-between">
                <span className="text-lg font-black text-slate-900">メニュー</span>
                <button
                  type="button"
                  aria-label="メニューを閉じる"
                  onClick={() => setMenuOpen(false)}
                  className="flex h-12 w-12 items-center justify-center rounded-2xl bg-slate-100 text-slate-900"
                >
                  <X className="h-6 w-6" />
                </button>
              </div>
              <nav className="space-y-2">
                {tabs.map((t) => {
                  const Icon = t.icon;
                  return (
                    <NavLink
                      key={t.to}
                      to={t.to}
                      end={t.end}
                      onClick={() => setMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex min-h-14 items-center gap-3 rounded-2xl px-4 py-2.5 text-lg font-extrabold ${
                          isActive ? 'bg-slate-900 text-white' : 'bg-slate-50 text-slate-900'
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

            <div className="border-t border-slate-200 pt-4">
              <button
                type="button"
                onClick={() => void onRefreshApp()}
                disabled={updating}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 text-lg font-extrabold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-5 w-5 ${updating ? 'animate-spin' : ''}`} />
                {updating ? '更新中…' : 'アプリを更新'}
              </button>
            </div>
          </div>
        </div>
      )}

      <main className="mx-auto max-w-2xl px-4 py-5">
        <Outlet />
      </main>

      <nav
        aria-label="参加者下部メニュー"
        className="no-print liquid-glass-bar fixed inset-x-3 bottom-3 z-40 mx-auto flex max-w-xl items-center justify-around rounded-3xl p-1.5"
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          return (
            <NavLink
              key={t.to}
              to={t.to}
              end={t.end}
              className={({ isActive }) =>
                `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-xs font-extrabold transition ${
                  isActive ? 'bg-slate-900/90 text-white' : 'text-slate-900 hover:bg-white/60'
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
