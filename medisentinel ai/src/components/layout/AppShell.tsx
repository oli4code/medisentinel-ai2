import React, { useMemo, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Bell,
  Building2,
  Cpu,
  FileBarChart2,
  Home,
  LayoutDashboard,
  LogOut,
  Map as MapIcon,
  Menu,
  Moon,
  Pill,
  Settings,
  ShieldCheck,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { useTheme } from '../../context/ThemeContext';
import { AlertStatus, AppRoute } from '../../types/medisentinel';
import { ROLE_LABELS } from '../../lib/permissions';
import { BrandLogo } from '../common/BrandLogo';
import { AmbientBackground } from '../common/AmbientBackground';

interface AppShellProps {
  activeRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  onOpenLisaDrawer: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'map', label: 'Live Map', icon: MapIcon },
  { id: 'facilities', label: 'Facilities', icon: Building2 },
  { id: 'inventory', label: 'Medicine Inventory', icon: Pill },
  { id: 'intelligence', label: 'Intelligence', icon: Cpu },
  { id: 'lisa', label: 'LISA AI', icon: Sparkles },
  { id: 'alerts', label: 'Alerts', icon: Bell },
  { id: 'reports', label: 'Reports', icon: FileBarChart2 },
  { id: 'admin', label: 'Administration', icon: ShieldCheck },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const AppShell: React.FC<AppShellProps> = ({
  activeRoute,
  onNavigate,
  onOpenLisaDrawer,
  children,
}) => {
  const { currentUser, mode, alerts, hasSimulatedData, signOut, toasts, dismissToast } = useMediSentinel();
  const { theme, toggleTheme } = useTheme();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const openAlertsCount = useMemo(
    () => alerts.filter((a) => a.status === AlertStatus.OPEN).length,
    [alerts]
  );

  const activeTitle = NAV_ITEMS.find((n) => n.id === activeRoute)?.label || 'Home';

  const handleSelectNav = (route: AppRoute) => {
    onNavigate(route);
    setMobileMenuOpen(false);
  };

  return (
    <div className="relative min-h-screen flex text-[var(--ms-text-primary)]">
      <AmbientBackground />

      {/* Desktop Frosted Rainbow Glass Sidebar */}
      <aside className="relative z-10 hidden lg:flex lg:flex-col lg:w-64 lg:shrink-0 sticky top-0 h-screen p-3 no-print">
        <div className="ms-glass ms-prism-ring rounded-2xl flex flex-col h-full overflow-hidden">
          <div className="h-[2px] w-full ms-rainbow-bar opacity-80 shrink-0" />
          <div className="h-16 px-4 flex items-center border-b border-[var(--ms-glass-edge)]">
            <button
              type="button"
              onClick={() => handleSelectNav('home')}
              className="text-left focus-visible:outline-cyan-500 rounded-lg"
            >
              <BrandLogo variant={theme === 'dark' ? 'dark' : 'light'} size="sm" />
            </button>
          </div>

          <nav className="flex-1 px-2.5 py-3 space-y-0.5 overflow-y-auto" aria-label="Primary navigation">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeRoute === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectNav(item.id)}
                  className={`w-full flex items-center justify-between gap-2.5 px-3 py-2 rounded-xl text-[13px] font-medium transition-all whitespace-nowrap ${
                    active
                      ? 'ms-nav-active text-[#0B1E3B] dark:text-white'
                      : 'border border-transparent text-[var(--ms-text-secondary)] hover:bg-white/40 dark:hover:bg-white/8 hover:text-[var(--ms-text-primary)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <Icon
                      className={`w-4 h-4 shrink-0 ${
                        active
                          ? 'text-cyan-600 dark:text-cyan-300'
                          : item.id === 'lisa'
                          ? 'text-violet-500 dark:text-violet-300'
                          : ''
                      }`}
                    />
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.id === 'alerts' && openAlertsCount > 0 && (
                    <span className="font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-md bg-red-500/15 text-red-600 dark:text-red-300 tabular-nums">
                      {openAlertsCount}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          <div className="p-3 border-t border-[var(--ms-glass-edge)] bg-white/25 dark:bg-slate-950/25">
            <div className="min-w-0 mb-2.5 px-1">
              <p className="text-xs font-semibold text-[var(--ms-text-primary)] truncate">
                {currentUser?.displayName}
              </p>
              <p className="text-[11px] text-cyan-700 dark:text-cyan-300 truncate">
                {currentUser ? ROLE_LABELS[currentUser.role] : ''}
                {currentUser?.assignedDistrict ? ` · ${currentUser.assignedDistrict}` : ''}
              </p>
            </div>
            <button
              type="button"
              onClick={signOut}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)] ms-glass-subtle hover:border-cyan-500/35 rounded-xl transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              Sign Out
            </button>
          </div>
        </div>
      </aside>

      {/* Mobile Glass Drawer */}
      <AnimatePresence>
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
              onClick={() => setMobileMenuOpen(false)}
            />
            <motion.aside
              initial={{ x: -280 }}
              animate={{ x: 0 }}
              exit={{ x: -280 }}
              transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
              className="relative w-72 max-w-[84vw] ms-glass-strong flex flex-col h-full shadow-2xl border-r border-[var(--ms-glass-edge)]"
            >
              <div className="h-16 px-4 flex items-center justify-between border-b border-[var(--ms-glass-edge)]">
                <BrandLogo variant={theme === 'dark' ? 'dark' : 'light'} size="sm" />
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  className="text-[var(--ms-text-muted)] hover:text-[var(--ms-text-primary)] p-1.5 rounded-lg"
                  aria-label="Close navigation"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="flex-1 px-3 py-3 space-y-0.5 overflow-y-auto">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const active = activeRoute === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleSelectNav(item.id)}
                      className={`w-full flex items-center justify-between gap-2.5 px-3 py-2.5 rounded-xl text-sm font-medium ${
                        active
                          ? 'ms-nav-active text-[#0B1E3B] dark:text-white'
                          : 'border border-transparent text-[var(--ms-text-secondary)] hover:bg-white/40 dark:hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2.5">
                        <Icon className="w-4 h-4 shrink-0" />
                        <span>{item.label}</span>
                      </span>
                      {item.id === 'alerts' && openAlertsCount > 0 && (
                        <span className="font-mono text-xs text-red-600 dark:text-red-300 tabular-nums">
                          {openAlertsCount}
                        </span>
                      )}
                    </button>
                  );
                })}
              </nav>
              <div className="p-4 border-t border-[var(--ms-glass-edge)]">
                <p className="text-xs font-semibold text-[var(--ms-text-primary)] truncate">
                  {currentUser?.displayName}
                </p>
                <p className="text-[11px] text-cyan-700 dark:text-cyan-300 mb-3">
                  {currentUser ? ROLE_LABELS[currentUser.role] : ''}
                </p>
                <button
                  type="button"
                  onClick={signOut}
                  className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium ms-glass-subtle rounded-xl"
                >
                  <LogOut className="w-3.5 h-3.5" /> Sign Out
                </button>
              </div>
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Column */}
      <div className="relative z-10 flex-1 flex flex-col min-w-0">
        {/* Floating Glass Top Bar */}
        <header className="sticky top-0 z-30 px-3 sm:px-5 lg:px-6 pt-3 no-print">
          <div className="ms-glass ms-prism-ring rounded-2xl h-14 px-3.5 sm:px-5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileMenuOpen(true)}
                className="lg:hidden p-1.5 text-[var(--ms-text-secondary)] hover:text-[var(--ms-text-primary)] rounded-lg"
                aria-label="Open menu"
              >
                <Menu className="w-5 h-5" />
              </button>
              <div className="flex items-center gap-2.5 min-w-0">
                <span className="text-sm font-bold text-[var(--ms-text-primary)] truncate whitespace-nowrap">
                  {activeTitle}
                </span>
                {(mode === 'sandbox' || hasSimulatedData) && (
                  <span className="hidden sm:inline text-[11px] font-medium text-amber-700 dark:text-amber-300 whitespace-nowrap">
                    · Simulated Data
                  </span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
              {activeRoute !== 'lisa' && (
                <button
                  type="button"
                  onClick={onOpenLisaDrawer}
                  className="hidden sm:inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold ms-btn-prism whitespace-nowrap"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  LISA AI
                </button>
              )}

              <button
                type="button"
                onClick={() => onNavigate('alerts')}
                className={`relative inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-medium whitespace-nowrap transition-colors ${
                  activeRoute === 'alerts'
                    ? 'bg-cyan-500/15 text-cyan-700 dark:text-cyan-200'
                    : 'text-[var(--ms-text-secondary)] hover:bg-slate-500/10 hover:text-[var(--ms-text-primary)]'
                }`}
                aria-label="Open notifications"
              >
                <Bell className="w-4 h-4" />
                {openAlertsCount > 0 && (
                  <span className="font-mono text-[11px] font-semibold text-red-600 dark:text-red-400 tabular-nums">
                    {openAlertsCount}
                  </span>
                )}
              </button>

              {/* Theme Switch */}
              <button
                type="button"
                onClick={toggleTheme}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl ms-glass-subtle hover:border-cyan-500/40 text-xs font-medium text-[var(--ms-text-primary)] transition-colors"
                aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
                title={theme === 'dark' ? 'Switch to Light Mode' : 'Switch to Dark Mode'}
              >
                {theme === 'dark' ? (
                  <>
                    <Sun className="w-3.5 h-3.5 text-amber-300" />
                    <span className="hidden md:inline">Light</span>
                  </>
                ) : (
                  <>
                    <Moon className="w-3.5 h-3.5 text-[#0B1E3B]" />
                    <span className="hidden md:inline">Dark</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="hidden md:inline-flex items-center gap-2 pl-2 pr-3 py-1 rounded-xl ms-glass-subtle hover:border-cyan-500/35 text-xs font-semibold text-[var(--ms-text-primary)] whitespace-nowrap transition-colors"
              >
                <span className="w-6 h-6 rounded-lg bg-cyan-600/20 text-cyan-700 dark:text-cyan-200 flex items-center justify-center text-[11px] font-bold">
                  {(currentUser?.displayName || 'U').slice(0, 1).toUpperCase()}
                </span>
                <span>{currentUser?.displayName.split(' ')[0]}</span>
              </button>
            </div>
          </div>
        </header>

        {/* Simulated Banner */}
        {mode === 'sandbox' && (
          <div className="px-3 sm:px-5 lg:px-6 pt-2.5 no-print">
            <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-xs text-amber-900 dark:text-amber-200 flex flex-wrap items-center justify-between gap-2">
              <span>
                <strong>Demonstration Mode:</strong> Displaying fictional <span className="font-semibold">SIMULATED</span> Rwanda healthcare records stored locally in this browser.
              </span>
              <button
                type="button"
                onClick={() => onNavigate('settings')}
                className="font-semibold underline whitespace-nowrap hover:opacity-80"
              >
                Manage data or sign in
              </button>
            </div>
          </div>
        )}

        <main className="flex-1 p-3 sm:p-5 lg:p-6 max-w-[1480px] w-full mx-auto">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeRoute}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            >
              {children}
            </motion.div>
          </AnimatePresence>
        </main>
      </div>

      {/* Toast Stack */}
      {toasts.length > 0 && (
        <div
          className="fixed bottom-4 left-4 z-50 space-y-2 max-w-sm w-full px-4 sm:px-0 no-print"
          aria-live="polite"
        >
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`flex items-start justify-between gap-3 px-4 py-3 rounded-xl border text-xs shadow-xl backdrop-blur-xl ${
                t.tone === 'error'
                  ? 'bg-red-950/85 border-red-500/40 text-red-100'
                  : t.tone === 'success'
                  ? 'bg-emerald-950/85 border-emerald-500/40 text-emerald-100'
                  : 'bg-[#0B1E3B]/90 border-cyan-500/35 text-white'
              }`}
            >
              <span className="leading-relaxed">{t.text}</span>
              <button
                type="button"
                onClick={() => dismissToast(t.id)}
                className="opacity-70 hover:opacity-100 shrink-0"
                aria-label="Dismiss message"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
