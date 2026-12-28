import React from 'react';
import {
  Activity,
  ArrowRight,
  Database,
  Lock,
  MapPin,
  Moon,
  ShieldCheck,
  Sparkles,
  Sun,
} from 'lucide-react';
import { BrandLogo } from '../common/BrandLogo';
import { AmbientBackground } from '../common/AmbientBackground';
import { useMediSentinel } from '../../context/MediSentinelContext';
import { useTheme } from '../../context/ThemeContext';
import { UserRole } from '../../types/medisentinel';
import visionHeroImg from '../../assets/images/rwanda_health_vision_hero_1798467836031.jpg';

export const LoginView: React.FC = () => {
  const { signInWithGoogle, enterSandboxMode, connectionStatus } = useMediSentinel();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="min-h-screen text-[var(--ms-text-primary)] flex flex-col justify-between p-4 sm:p-8 lg:p-10 relative">
      <AmbientBackground />

      {/* Top Bar */}
      <div className="relative z-10 max-w-6xl w-full mx-auto flex items-center justify-between gap-4">
        <BrandLogo variant={theme === 'dark' ? 'dark' : 'light'} size="md" />
        <button
          type="button"
          onClick={toggleTheme}
          className="ms-glass-subtle px-3 py-1.5 rounded-xl inline-flex items-center gap-2 text-xs font-medium text-[var(--ms-text-primary)] hover:border-cyan-500/40 transition-colors"
        >
          {theme === 'dark' ? (
            <>
              <Sun className="w-3.5 h-3.5 text-amber-300" />
              Light Mode
            </>
          ) : (
            <>
              <Moon className="w-3.5 h-3.5 text-[#0B1E3B]" />
              Dark Mode
            </>
          )}
        </button>
      </div>

      {/* Main Split Glass Card */}
      <div className="relative z-10 max-w-6xl w-full mx-auto my-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 relative rounded-3xl overflow-hidden ms-prism-ring shadow-2xl flex flex-col justify-between p-8 sm:p-10 min-h-[420px]">
          {/* Fitted Rwanda hospital vision backdrop */}
          <img
            src={visionHeroImg}
            alt="Modern glass hospital campus overlooking misty green hills of Rwanda at sunrise"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-[#050b18]/92 via-[#071229]/70 to-[#071229]/45" />

          <div className="relative z-10">
            <p className="text-xs font-medium tracking-wide text-cyan-200">
              Republic of Rwanda · Healthcare Intelligence Platform
            </p>
            <h1 className="mt-3 text-3xl sm:text-4xl lg:text-[42px] font-bold leading-[1.12] tracking-tight text-white">
              A Smarter Way to{' '}
              <span className="bg-gradient-to-r from-cyan-300 via-violet-300 to-amber-200 bg-clip-text text-transparent">
                Protect Every Life.
              </span>
            </h1>
            <p className="mt-4 text-sm leading-relaxed text-slate-200 max-w-xl">
              Centralized visibility across hospitals, health centres, clinics, and pharmacies.
              Monitor essential medicine availability, detect shortages early, and coordinate
              human-approved redistributions with LISA AI strategic intelligence.
            </p>
          </div>

          <div className="relative z-10 mt-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5 pt-6 border-t border-white/15">
            {[
              {
                icon: MapPin,
                title: 'Live Geospatial Map',
                desc: 'Interactive Rwanda-wide facility mapping with district and medicine filters.',
              },
              {
                icon: Activity,
                title: 'Threshold Classification',
                desc: 'Automatic shortage, low stock, adequate, excess, and expiry detection.',
              },
              {
                icon: Sparkles,
                title: 'LISA AI Assistant',
                desc: 'Database-grounded logistics briefings powered by Gemini.',
              },
              {
                icon: ShieldCheck,
                title: 'Role-Based Governance',
                desc: 'Scoped access for national, district, facility, and oversight teams.',
              },
            ].map((item) => {
              const Icon = item.icon;
              return (
                <div
                  key={item.title}
                  className="rounded-2xl p-4 flex items-start gap-3 bg-white/10 border border-white/20 backdrop-blur-md"
                >
                  <div className="w-8 h-8 rounded-xl bg-cyan-400/20 border border-cyan-300/35 flex items-center justify-center shrink-0">
                    <Icon className="w-4 h-4 text-cyan-200" />
                  </div>
                  <div>
                    <h2 className="text-xs font-bold text-white">{item.title}</h2>
                    <p className="text-[11px] text-slate-200 mt-0.5 leading-relaxed">
                      {item.desc}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Auth Glass Panel */}
        <div className="lg:col-span-5 ms-glass-strong ms-prism-ring rounded-3xl p-8 sm:p-9 flex flex-col justify-center">
          <div className="inline-flex items-center gap-2 text-[11px] font-semibold text-cyan-700 dark:text-cyan-300 mb-2">
            <Lock className="w-3.5 h-3.5" />
            Authorized Access
          </div>
          <h2 className="text-xl font-bold text-[var(--ms-text-primary)]">Sign in to MediSentinel 2.0</h2>
          <p className="mt-1.5 text-xs text-[var(--ms-text-secondary)] leading-relaxed">
            Use your authorized Google account for live Cloud Firestore sync, or explore immediately in simulated evaluation mode.
          </p>

          <div className="mt-7 space-y-3">
            <button
              type="button"
              onClick={signInWithGoogle}
              className="w-full ms-btn-prism inline-flex items-center justify-center gap-3 px-4 py-3 text-xs font-semibold rounded-xl"
            >
              <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                <path fill="#4285F4" d="M23.7 12.3c0-.8-.1-1.6-.2-2.4H12v4.6h6.6c-.3 1.5-1.1 2.8-2.4 3.6v3h3.9c2.3-2.1 3.6-5.2 3.6-8.8z" />
                <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-2.9l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.8-2.1-6.8-5H1.2v3.1C3.2 21.3 7.3 24 12 24z" />
                <path fill="#FBBC05" d="M5.2 14.3c-.2-.7-.4-1.5-.4-2.3s.1-1.6.4-2.3V6.6H1.2C.4 8.2 0 10.1 0 12s.4 3.8 1.2 5.4l4-3.1z" />
                <path fill="#EA4335" d="M12 4.8c1.8 0 3.3.6 4.6 1.8l3.4-3.4C17.9 1.2 15.2 0 12 0 7.3 0 3.2 2.7 1.2 6.6l4 3.1c1-2.9 3.6-4.9 6.8-4.9z" />
              </svg>
              Continue with Google Account
            </button>

            <div className="relative py-2 flex items-center">
              <div className="flex-grow border-t border-[var(--ms-glass-edge)]" />
              <span className="px-3 text-[11px] text-[var(--ms-text-muted)]">or evaluate immediately</span>
              <div className="flex-grow border-t border-[var(--ms-glass-edge)]" />
            </div>

            <button
              type="button"
              onClick={() => enterSandboxMode(UserRole.SUPER_ADMIN)}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-3 text-xs font-semibold text-[var(--ms-text-primary)] ms-glass-subtle hover:border-cyan-500/45 rounded-xl transition-colors"
            >
              Open Simulated Demonstration Mode
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>

          <div className="mt-6 pt-5 border-t border-[var(--ms-glass-edge)] space-y-2 text-[11px] text-[var(--ms-text-secondary)]">
            <div className="flex items-start gap-2">
              <Database className="w-4 h-4 text-cyan-600 dark:text-cyan-300 shrink-0 mt-0.5" />
              <span>
                {connectionStatus.ok
                  ? 'Cloud Firestore database provisioned and ready for authenticated sessions.'
                  : connectionStatus.message}
              </span>
            </div>
            <p className="text-[var(--ms-text-muted)] leading-relaxed">
              Demonstration mode loads fictional Rwanda healthcare records clearly labeled{' '}
              <span className="font-semibold text-amber-700 dark:text-amber-300">SIMULATED</span> for evaluation only.
            </p>
          </div>
        </div>
      </div>

      {/* Footer */}
      <div className="relative z-10 max-w-6xl w-full mx-auto text-[11px] text-[var(--ms-text-muted)] flex flex-wrap items-center justify-between gap-2">
        <span>MediSentinel 2.0 · Intelligent Healthcare Resource Monitoring</span>
        <span>Prepared for Ministry of Health &amp; RISA Evaluation</span>
      </div>
    </div>
  );
};
