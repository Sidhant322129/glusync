import { createElement, useEffect, useState } from 'react';
import { AnimatePresence, motion as Motion } from 'motion/react';
import { BarChart3, ClipboardList, LayoutDashboard, LogOut, Menu, User, X } from 'lucide-react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { BrandLogo } from '../components/common/BrandLogo.jsx';
import { ThemeSelector } from '../components/common/ThemeSelector.jsx';
import { MOTION_TOKENS } from '../components/motion/motionTokens.js';
import { useNotification } from '../context/NotificationContext.jsx';
import { useAuth } from '../hooks/useAuth.js';
import { APP_DISCLAIMER } from '../utils/constants.js';

const NAV_ITEMS = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/readings', label: 'Readings', icon: ClipboardList },
  { to: '/reports', label: 'Reports', icon: BarChart3 },
  { to: '/profile', label: 'Profile', icon: User },
];

const PAGE_TITLES = {
  '/dashboard': 'Dashboard',
  '/readings': 'Glucose Readings',
  '/reports': 'Reports',
  '/profile': 'Profile',
};

export function AppLayout() {
  const { user, logout } = useAuth();
  const { notify } = useNotification();
  const navigate = useNavigate();
  const location = useLocation();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const pageTitle = PAGE_TITLES[location.pathname] || 'GluSync';

  useEffect(() => {
    setDrawerOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    if (!drawerOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setDrawerOpen(false);
      }
    };
    document.addEventListener('keydown', onKeyDown);
    return () => document.removeEventListener('keydown', onKeyDown);
  }, [drawerOpen]);

  const handleLogout = () => {
    setDrawerOpen(false);
    logout();
    notify({ type: 'info', message: 'You have been logged out.' });
    navigate('/login', { replace: true });
  };

  return (
    <div className="glu-page-bg min-h-screen md:flex">
      {/* Desktop / Tablet Sidebar */}
      <aside className="glu-surface hidden border-r md:sticky md:top-0 md:flex md:h-screen md:w-60 md:shrink-0 md:flex-col lg:w-64">
        <div className="border-b px-5 py-5" style={{ borderColor: 'var(--color-border)' }}>
          <BrandLogo />
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1 px-3 py-4">
          {NAV_ITEMS.map(({ to, label, icon }) => {
            const isActive = location.pathname === to;
            return (
              <NavLink
                key={to}
                to={to}
                className={`relative flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                  isActive ? 'glu-nav-active font-semibold' : 'glu-nav-idle'
                }`}
              >
                {isActive && (
                  <Motion.span
                    layoutId="desktop-active-nav"
                    transition={{ duration: MOTION_TOKENS.standardDuration, ease: MOTION_TOKENS.ease }}
                    className="absolute inset-0 -z-10 rounded-xl"
                    style={{ backgroundColor: 'var(--color-mint-soft)' }}
                  />
                )}
                {createElement(icon, { className: 'h-5 w-5 shrink-0', 'aria-hidden': true })}
                <span>{label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="border-t p-4" style={{ borderColor: 'var(--color-border)' }}>
          <div className="mb-3 min-w-0 px-1">
            <p className="glu-text-primary truncate text-sm font-semibold">{user?.name}</p>
            <p className="glu-text-muted truncate text-xs">{user?.email}</p>
          </div>
          <button
            type="button"
            onClick={handleLogout}
            className="glu-btn-secondary flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold"
          >
            <LogOut className="h-4 w-4" aria-hidden="true" />
            <span>Log out</span>
          </button>
        </div>
      </aside>

      {/* Main Content Shell */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="glu-surface sticky top-0 z-30 flex items-center justify-between gap-2 border-b px-4 py-3 backdrop-blur-sm sm:px-6 md:py-3.5">
          <div className="flex min-w-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open navigation menu"
              aria-expanded={drawerOpen}
              aria-controls="mobile-nav-drawer"
              className="glu-btn-secondary inline-flex h-11 w-11 shrink-0 cursor-pointer items-center justify-center rounded-xl md:hidden"
            >
              <Menu className="h-5 w-5" aria-hidden="true" />
            </button>
            <div className="md:hidden">
              <BrandLogo compact />
            </div>
            <h1 className="glu-text-primary hidden truncate text-lg font-bold tracking-tight md:block">
              {pageTitle}
            </h1>
          </div>

          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <ThemeSelector compact />
            <span className="glu-text-muted hidden max-w-[180px] truncate text-sm font-medium lg:inline">
              {user?.name}
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-5 pb-10 sm:px-6 md:py-7">
          <Outlet />
          <footer
            className="glu-text-muted mt-10 border-t pt-4 text-center text-xs"
            style={{ borderColor: 'var(--color-border)' }}
          >
            {APP_DISCLAIMER}
          </footer>
        </main>
      </div>

      {/* Accessible Mobile Navigation Drawer */}
      <AnimatePresence>
        {drawerOpen && (
          <Motion.div
            key="mobile-drawer-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: MOTION_TOKENS.microDuration }}
            className="fixed inset-0 z-50 flex bg-slate-950/60 backdrop-blur-[2px] md:hidden"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setDrawerOpen(false);
            }}
          >
            <Motion.div
              id="mobile-nav-drawer"
              role="dialog"
              aria-modal="true"
              aria-label="Mobile navigation"
              initial={{ x: '-100%' }}
              animate={{ x: 0 }}
              exit={{ x: '-100%' }}
              transition={{ duration: MOTION_TOKENS.standardDuration, ease: MOTION_TOKENS.ease }}
              className="glu-surface flex h-full w-72 max-w-[85vw] flex-col border-r shadow-2xl"
            >
              <div
                className="flex items-center justify-between border-b px-4 py-4"
                style={{ borderColor: 'var(--color-border)' }}
              >
                <BrandLogo />
                <button
                  type="button"
                  onClick={() => setDrawerOpen(false)}
                  aria-label="Close navigation menu"
                  className="glu-text-muted inline-flex h-11 w-11 cursor-pointer items-center justify-center rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  <X className="h-5 w-5" aria-hidden="true" />
                </button>
              </div>

              <nav aria-label="Mobile navigation" className="flex-1 space-y-1 px-3 py-4">
                {NAV_ITEMS.map(({ to, label, icon }) => (
                  <NavLink
                    key={to}
                    to={to}
                    onClick={() => setDrawerOpen(false)}
                    className={({ isActive }) =>
                      `flex min-h-[44px] items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-colors ${
                        isActive ? 'glu-nav-active font-semibold' : 'glu-nav-idle'
                      }`
                    }
                  >
                    {createElement(icon, { className: 'h-5 w-5 shrink-0', 'aria-hidden': true })}
                    <span>{label}</span>
                  </NavLink>
                ))}
              </nav>

              <div className="border-t p-4" style={{ borderColor: 'var(--color-border)' }}>
                <div className="mb-3 min-w-0 px-1">
                  <p className="glu-text-primary truncate text-sm font-semibold">{user?.name}</p>
                  <p className="glu-text-muted truncate text-xs">{user?.email}</p>
                </div>
                <button
                  type="button"
                  onClick={handleLogout}
                  className="glu-btn-secondary flex min-h-[44px] w-full cursor-pointer items-center justify-center gap-2 rounded-xl px-3 py-2 text-sm font-semibold"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Log out</span>
                </button>
              </div>
            </Motion.div>
          </Motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
