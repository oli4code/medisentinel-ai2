import React, { useState } from 'react';

interface BrandLogoProps {
  variant?: 'dark' | 'light' | 'auto';
  size?: 'sm' | 'md' | 'lg';
  showWordmark?: boolean;
}

const OFFICIAL_LOGO_URL = '/assets/aistudio/MediSentinel_Shield_Logo_eee54c55.png';

/**
 * MediSentinel 2.0 official mark using the uploaded Shield emblem paired with crisp adaptive typography.
 */
export const BrandLogo: React.FC<BrandLogoProps> = ({
  variant = 'auto',
  size = 'md',
  showWordmark = true,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const dim = size === 'sm' ? 30 : size === 'lg' ? 44 : 34;

  const textClass =
    variant === 'dark'
      ? 'text-white'
      : variant === 'light'
      ? 'text-[#0B1E3B]'
      : 'text-[#0B1E3B] dark:text-white';

  const fontSize = size === 'sm' ? 'text-[15px]' : size === 'lg' ? 'text-xl' : 'text-[17px]';

  return (
    <div className="flex items-center gap-2.5 shrink-0">
      <div
        className="rounded-xl overflow-hidden flex items-center justify-center bg-white/95 p-0.5 shadow-sm ring-1 ring-slate-200/70 dark:ring-cyan-400/25 shrink-0"
        style={{ width: dim, height: dim }}
      >
        {!imgFailed ? (
          <img
            src={OFFICIAL_LOGO_URL}
            alt="MediSentinel Shield Logo"
            className="w-full h-full object-cover object-top scale-[1.55] translate-y-[12%]"
            onError={() => setImgFailed(true)}
          />
        ) : (
          <svg viewBox="0 0 36 36" fill="none" className="w-full h-full" aria-hidden="true">
            <path d="M18 3L5 8.5V17.4C5 25.1 10.5 31.8 18 33.8C25.5 31.8 31 25.1 31 17.4V8.5L18 3Z" fill="#0B1E3B" />
            <path d="M9 18.5H13.2L15.6 12.6L18.4 23.4L21.1 16L22.9 18.5H27" stroke="#22D3EE" strokeWidth="2.1" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        )}
      </div>
      {showWordmark && (
        <span
          className={`font-semibold tracking-tight whitespace-nowrap shrink-0 ${fontSize} ${textClass}`}
          style={{ fontFamily: 'var(--font-display)' }}
        >
          Medi<span className="text-[#0891B2] dark:text-[#22D3EE]">Sentinel</span>
        </span>
      )}
    </div>
  );
};
