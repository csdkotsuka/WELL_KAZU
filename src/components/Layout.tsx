import {
  Calendar,
  ClipboardList,
  Dumbbell,
  HeartHandshake,
  LayoutDashboard,
  LogOut,
  Menu,
  RefreshCw,
  Settings,
  Sparkles,
  User,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../lib/authContext';
import { memberDisplayName } from '../lib/format';
import { refreshPwaApp } from '../lib/pwa';

export function TherapistLayout() {
  const { me, refresh, logout } = useAuth();
  const { pathname, search } = useLocation();
  const [menuOpen, setMenuOpen] = useState(false);
  const [updating, setUpdating] = useState(false);

  useEffect(() => {
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    void refresh();
  }, [pathname, refresh]);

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
              <img src="/logo.png" alt="WELL_KAZU" className="h-10 w-10 rounded-xl object-contain shadow-xs" />
              <div>
                <span className="block text-base font-black text-slate-900">WELL_KAZU</span>
                <span className="block text-xs font-bold text-slate-700">理学療法士サポート</span>
              </div>
            </Link>
          </div>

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
                {[
                  ...mainNav,
                  { to: '/t/exercises', label: '体操一覧', icon: Dumbbell, end: false },
                  { to: '/t/settings', label: '設定', icon: Settings, end: false },
                ].map((it) => {
                  const Icon = it.icon;
                  return (
                    <NavLink
                      key={it.to}
                      to={it.to}
                      end={it.end}
                      onClick={() => setMenuOpen(false)}
                      className={({ isActive }) =>
                        `flex min-h-13 items-center gap-3 rounded-2xl px-4 py-2.5 text-base font-extrabold transition ${
                          isActive
                            ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
                            : 'bg-slate-50 text-slate-900 hover:bg-slate-100'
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
                disabled={updating}
                onClick={() => {
                  setUpdating(true);
                  void refreshPwaApp();
                }}
                className="flex min-h-12 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 text-base font-extrabold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-5 w-5 ${updating ? 'animate-spin' : ''}`} />
                {updating ? '更新中…' : 'アプリを最新版にする'}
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
          const isFromPersonal = search.includes('from=personal') && pathname.startsWith('/t/events/');
          return (
            <NavLink
              key={it.to}
              to={it.to}
              end={it.end}
              className={({ isActive }) => {
                const active = isFromPersonal
                  ? it.to === '/t/personal'
                  : isActive;
                return `flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-2 py-1.5 text-sm font-extrabold transition ${
                  active
                    ? 'bg-gradient-to-br from-orange-600/95 to-amber-700/95 text-white shadow-md shadow-orange-800/25'
                    : 'text-slate-900/85 hover:bg-white/50'
                }`;
              }}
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
    window.scrollTo(0, 0);
    document.documentElement.scrollTop = 0;
    document.body.scrollTop = 0;
    void refresh();
  }, [pathname, refresh]);

  const unreadCommunity = me?.unreadCommunityCount ?? 0;

  const tabs = [
    { to: '/m', label: '今日', icon: ClipboardList, end: true, badge: 0 },
    { to: '/m/events', label: '予約', icon: Calendar, end: false, badge: 0 },
    { to: '/m/community', label: '仲間', icon: HeartHandshake, end: false, badge: unreadCommunity },
    ...(me?.hasPersonal ? [{ to: '/m/posture', label: 'パーソナル', icon: Sparkles, end: false, badge: 0 }] : []),
    { to: '/m/me', label: 'マイページ', icon: User, end: false, badge: 0 },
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
              <img src="/logo.png" alt="WELL_KAZU" className="h-10 w-10 rounded-xl object-contain shadow-xs" />
              <div>
                <span className="block text-base font-black text-slate-900">WELL_KAZU</span>
                <span className="block text-xs font-bold text-slate-700">
                  {memberDisplayName(me?.name, me?.nickname)} さん
                </span>
              </div>
            </Link>
          </div>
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
                          isActive
                            ? 'bg-gradient-to-br from-orange-600 to-orange-700 text-white shadow-sm'
                            : 'bg-slate-50 text-slate-900'
                        }`
                      }
                    >
                      <Icon className="h-5 w-5" />
                      <span className="flex-1">{t.label}</span>
                      {t.badge > 0 && (
                        <span className="inline-flex min-w-6 items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-xs font-black text-white">
                          {t.badge > 99 ? '99+' : t.badge}
                        </span>
                      )}
                    </NavLink>
                  );
                })}
              </nav>
            </div>

            <div className="border-t border-slate-200 pt-4">
              <button
                type="button"
                disabled={updating}
                onClick={() => {
                  setUpdating(true);
                  void refreshPwaApp();
                }}
                className="flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-slate-300 bg-slate-50 text-lg font-extrabold text-slate-900 hover:bg-slate-100 disabled:opacity-60"
              >
                <RefreshCw className={`h-5 w-5 ${updating ? 'animate-spin' : ''}`} />
                {updating ? '更新中…' : 'アプリを最新版にする'}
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
              onClick={() => {
                window.scrollTo(0, 0);
                document.documentElement.scrollTop = 0;
                document.body.scrollTop = 0;
              }}
              className={({ isActive }) =>
                `relative flex min-h-14 flex-1 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-xs font-extrabold transition ${
                  isActive
                    ? 'bg-gradient-to-br from-orange-600/95 to-amber-700/95 text-white shadow-md shadow-orange-800/25'
                    : 'text-slate-900/85 hover:bg-white/50'
                }`
              }
            >
              <span className="relative">
                <Icon className="h-5 w-5" />
                {t.badge > 0 && (
                  <span
                    aria-label={`新着 ${t.badge} 件`}
                    className="absolute -top-1.5 -right-2.5 inline-flex min-w-4 items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] leading-4 font-black text-white shadow"
                  >
                    {t.badge > 99 ? '99+' : t.badge}
                  </span>
                )}
              </span>
              <span className="whitespace-nowrap">{t.label}</span>
            </NavLink>
          );
        })}
      </nav>
    </div>
  );
}
