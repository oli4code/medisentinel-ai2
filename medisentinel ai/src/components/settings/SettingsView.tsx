import React, { useState } from 'react';
import { Database, Moon, ShieldCheck, Sun, Trash2, Upload } from 'lucide-react';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { useTheme } from '../../context/ThemeContext';
import { UserRole } from '../../types/medisentinel';
import { FIREBASE_META } from '../../lib/firebase';
import { canManageDemoData, ROLE_DESCRIPTIONS, ROLE_LABELS } from '../../lib/permissions';
import { ConfirmDialog } from '../common/ConfirmDialog';

export const SettingsView: React.FC = () => {
  const {
    currentUser,
    mode,
    connectionStatus,
    hasSimulatedData,
    switchSandboxRole,
    seedDemoData,
    removeDemoData,
    signInWithGoogle,
  } = useMediSentinel();
  const { theme, setTheme } = useTheme();

  const [confirmClearDemo, setConfirmClearDemo] = useState(false);
  const [confirmSeedDemo, setConfirmSeedDemo] = useState(false);
  const [busy, setBusy] = useState(false);

  const handleSeed = async () => {
    setBusy(true);
    try {
      await seedDemoData();
      setConfirmSeedDemo(false);
    } finally {
      setBusy(false);
    }
  };

  const handleClear = async () => {
    setBusy(true);
    try {
      await removeDemoData();
      setConfirmClearDemo(false);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-cyan-700 dark:text-cyan-300">
          Preferences &amp; System
        </p>
        <h1 className="text-2xl font-bold text-[var(--ms-text-primary)] tracking-tight">Settings</h1>
        <p className="text-xs text-[var(--ms-text-secondary)] mt-1">
          Configure visual appearance, Firebase connection status, and demonstration data controls.
        </p>
      </div>

      {/* Theme Selector */}
      <div className="ms-glass rounded-2xl p-6 space-y-4">
        <div>
          <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">Appearance Theme</h2>
          <p className="text-xs text-[var(--ms-text-muted)] mt-0.5">
            Choose between deep midnight glass and frosted daylight glass. Your preference is saved automatically.
          </p>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 max-w-xl">
          <button
            type="button"
            onClick={() => setTheme('dark')}
            className={`text-left p-4 rounded-2xl border transition-all flex items-start gap-3 ${
              theme === 'dark'
                ? 'border-cyan-500/60 bg-cyan-500/12'
                : 'border-[var(--ms-glass-edge)] ms-glass-subtle hover:border-cyan-500/35'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-[#050C1A] border border-cyan-500/30 flex items-center justify-center shrink-0">
              <Moon className="w-4 h-4 text-cyan-300" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--ms-text-primary)]">Dark Mode</p>
              <p className="text-[11px] text-[var(--ms-text-muted)] mt-0.5">
                Deep navy ambient canvas with translucent dark glass panels.
              </p>
            </div>
          </button>

          <button
            type="button"
            onClick={() => setTheme('light')}
            className={`text-left p-4 rounded-2xl border transition-all flex items-start gap-3 ${
              theme === 'light'
                ? 'border-cyan-500/60 bg-cyan-500/12'
                : 'border-[var(--ms-glass-edge)] ms-glass-subtle hover:border-cyan-500/35'
            }`}
          >
            <div className="w-9 h-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0">
              <Sun className="w-4 h-4 text-amber-500" />
            </div>
            <div>
              <p className="text-xs font-bold text-[var(--ms-text-primary)]">Light Mode</p>
              <p className="text-[11px] text-[var(--ms-text-muted)] mt-0.5">
                Clean white frosted glass with deep navy typography.
              </p>
            </div>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {/* Backend & Environment Info */}
        <div className="ms-glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <Database className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">
              Cloud Firestore &amp; Authentication
            </h2>
          </div>
          <dl className="divide-y divide-[var(--ms-glass-edge)] text-xs">
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--ms-text-muted)]">Active Session Mode</dt>
              <dd className="font-semibold text-[var(--ms-text-primary)]">
                {mode === 'firestore' ? 'Live Cloud Firestore' : 'Local Simulated Sandbox'}
              </dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--ms-text-muted)]">Firebase Project ID</dt>
              <dd className="font-mono text-[var(--ms-text-primary)]">{FIREBASE_META.projectId}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--ms-text-muted)]">Firestore Database ID</dt>
              <dd className="font-mono text-[var(--ms-text-primary)] truncate">{FIREBASE_META.databaseId}</dd>
            </div>
            <div className="py-2.5 flex justify-between gap-4">
              <dt className="text-[var(--ms-text-muted)]">Database Connectivity</dt>
              <dd className={connectionStatus.ok ? 'text-emerald-600 dark:text-emerald-400 font-semibold' : 'text-red-600 dark:text-red-400 font-semibold'}>
                {connectionStatus.message}
              </dd>
            </div>
          </dl>
          {mode === 'sandbox' && (
            <div className="pt-2">
              <p className="text-xs text-[var(--ms-text-secondary)] mb-3 leading-relaxed">
                You are evaluating MediSentinel in local browser storage. Sign in with Google to persist records securely in Cloud Firestore under hardened role-based security rules.
              </p>
              <button
                type="button"
                onClick={signInWithGoogle}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#0B1E3B] dark:bg-cyan-600 rounded-xl hover:bg-[#163059] dark:hover:bg-cyan-500 transition-colors"
              >
                Connect with Google Account
              </button>
            </div>
          )}
        </div>

        {/* Demo Data Management */}
        <div className="ms-glass rounded-2xl p-6 space-y-4">
          <div className="flex items-center gap-2.5">
            <ShieldCheck className="w-5 h-5 text-cyan-600 dark:text-cyan-300" />
            <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">
              Demonstration Data Controls
            </h2>
          </div>
          <p className="text-xs text-[var(--ms-text-secondary)] leading-relaxed">
            Every fictional demonstration record is strictly tagged with{' '}
            <code className="font-mono text-[11px] bg-cyan-500/12 px-1.5 py-0.5 rounded">isSimulated: true</code>{' '}
            so it is never confused with verified government data and can be cleanly removed before production deployment.
          </p>
          <p className="text-xs text-[var(--ms-text-primary)]">
            Current simulated dataset status:{' '}
            <strong className={hasSimulatedData ? 'text-amber-600 dark:text-amber-300' : 'text-emerald-600 dark:text-emerald-400'}>
              {hasSimulatedData ? 'Active (contains SIMULATED records)' : 'Clean (no simulated records)'}
            </strong>
          </p>

          {canManageDemoData(currentUser) ? (
            <div className="flex flex-wrap gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setConfirmSeedDemo(true)}
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-white bg-cyan-600 rounded-xl hover:bg-cyan-500 transition-colors"
              >
                <Upload className="w-3.5 h-3.5" />
                {mode === 'firestore' ? 'Seed Simulated Data to Firestore' : 'Reset Simulated Dataset'}
              </button>
              {hasSimulatedData && (
                <button
                  type="button"
                  onClick={() => setConfirmClearDemo(true)}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold text-red-600 dark:text-red-300 ms-glass-subtle border-red-500/35 hover:bg-red-500/10 rounded-xl transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Remove All Simulated Records
                </button>
              )}
            </div>
          ) : (
            <p className="text-xs text-[var(--ms-text-muted)]">
              Only Super Admins and National Admins can seed or remove demonstration records.
            </p>
          )}
        </div>
      </div>

      {/* Sandbox Role Switcher */}
      {mode === 'sandbox' && (
        <div className="ms-glass rounded-2xl p-6">
          <h2 className="text-sm font-bold text-[var(--ms-text-primary)]">
            Test Role-Based Access Control (Simulated Session Only)
          </h2>
          <p className="text-xs text-[var(--ms-text-secondary)] mt-1 mb-4">
            Switch your active demonstration role to verify how permissions change across facilities, inventory, approvals, reports, and user management. Real Cloud Firestore sessions strictly enforce roles on the server via security rules.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {Object.values(UserRole).map((role) => {
              const active = currentUser?.role === role;
              return (
                <button
                  key={role}
                  type="button"
                  onClick={() => switchSandboxRole(role)}
                  className={`text-left p-3.5 rounded-xl border transition-all ${
                    active
                      ? 'border-cyan-500/60 bg-cyan-500/14'
                      : 'border-[var(--ms-glass-edge)] ms-glass-subtle hover:border-cyan-500/35'
                  }`}
                >
                  <p className="text-xs font-bold text-[var(--ms-text-primary)]">{ROLE_LABELS[role]}</p>
                  <p className="text-[11px] text-[var(--ms-text-secondary)] mt-1 leading-relaxed">
                    {ROLE_DESCRIPTIONS[role]}
                  </p>
                </button>
              );
            })}
          </div>
        </div>
      )}

      <ConfirmDialog
        open={confirmSeedDemo}
        title="Seed Simulated Demonstration Dataset"
        description="This adds clearly labeled SIMULATED fictional Rwanda healthcare facilities, medicines, inventory records, shortages, excess stock, alerts, and redistribution recommendations."
        confirmLabel="Seed Simulated Data"
        loading={busy}
        onConfirm={handleSeed}
        onCancel={() => setConfirmSeedDemo(false)}
      />

      <ConfirmDialog
        open={confirmClearDemo}
        title="Remove All Simulated Records"
        description="This permanently removes all records flagged with isSimulated: true so your platform is clean for verified government production data. Real non-simulated records are preserved."
        confirmLabel="Remove Simulated Data"
        destructive
        loading={busy}
        onConfirm={handleClear}
        onCancel={() => setConfirmClearDemo(false)}
      />
    </div>
  );
};
