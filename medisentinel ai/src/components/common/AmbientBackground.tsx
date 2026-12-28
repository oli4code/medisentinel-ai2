import React from 'react';
import { useTheme } from '../../context/ThemeContext';

/**
 * Full-bleed fitted background layer using the user's attached reference
 * artwork blended with an iridescent rainbow prism wash and contrast scrim.
 */
export const AmbientBackground: React.FC = () => {
  const { theme } = useTheme();
  const isDark = theme === 'dark';

  return (
    <div
      className="fixed inset-0 z-0 pointer-events-none overflow-hidden select-none"
      aria-hidden="true"
    >
      {/* Base solid theme fill */}
      <div className={`absolute inset-0 ${isDark ? 'bg-[#050b18]' : 'bg-[#eef4fb]'}`} />

      {isDark ? (
        <>
          {/* Attached reference 1: Iridescent twilight botanical glass backdrop */}
          <img
            src="/assets/aistudio/HeartBloom_v2__Cardiology_App___Heart_Health___1__73f6d059.jfif"
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.08] blur-[14px] opacity-45"
          />
          {/* Attached reference 2: Soft warm architectural glass depth */}
          <img
            src="/assets/aistudio/1111615120506085403__1__9c1ba709.jfif"
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.08] blur-[18px] opacity-25 mix-blend-screen"
          />
          {/* Measured dark scrim + rainbow prism light washes */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(135deg, rgba(5,11,24,0.78) 0%, rgba(10,18,40,0.68) 45%, rgba(8,14,32,0.82) 100%)',
            }}
          />
        </>
      ) : (
        <>
          {/* Attached reference 3: Frosted liquid glass rainbow kit */}
          <img
            src="/assets/aistudio/Navigation_hover_states_in_liquid_glass__what_actually_works_4ddbc87f.jfif"
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.08] blur-[20px] opacity-42"
          />
          {/* Attached reference 1 subtle tint for harmony */}
          <img
            src="/assets/aistudio/HeartBloom_v2__Cardiology_App___Heart_Health___1__73f6d059.jfif"
            alt=""
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover object-center scale-[1.1] blur-[28px] opacity-18"
          />
          {/* Bright airy scrim ensuring strong dark-on-light contrast */}
          <div
            className="absolute inset-0"
            style={{
              background:
                'linear-gradient(140deg, rgba(240,247,255,0.8) 0%, rgba(245,243,255,0.72) 50%, rgba(236,253,245,0.78) 100%)',
            }}
          />
        </>
      )}

      {/* Soft iridescent rainbow spectrum light glows */}
      <div
        className="absolute -top-28 -left-24 w-[48vw] h-[48vw] max-w-[680px] max-h-[680px] rounded-full blur-[110px]"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(34,211,238,0.28) 0%, rgba(59,130,246,0.14) 55%, transparent 75%)'
            : 'radial-gradient(circle, rgba(6,182,212,0.22) 0%, rgba(96,165,250,0.14) 55%, transparent 75%)',
        }}
      />
      <div
        className="absolute top-[10%] -right-24 w-[44vw] h-[44vw] max-w-[620px] max-h-[620px] rounded-full blur-[115px]"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(167,139,250,0.28) 0%, rgba(236,72,153,0.18) 55%, transparent 78%)'
            : 'radial-gradient(circle, rgba(167,139,250,0.22) 0%, rgba(244,114,182,0.16) 55%, transparent 78%)',
        }}
      />
      <div
        className="absolute -bottom-32 left-[22%] w-[46vw] h-[46vw] max-w-[640px] max-h-[640px] rounded-full blur-[120px]"
        style={{
          background: isDark
            ? 'radial-gradient(circle, rgba(52,211,153,0.18) 0%, rgba(251,191,36,0.14) 55%, transparent 78%)'
            : 'radial-gradient(circle, rgba(52,211,153,0.2) 0%, rgba(251,191,36,0.16) 55%, transparent 78%)',
        }}
      />
    </div>
  );
};
