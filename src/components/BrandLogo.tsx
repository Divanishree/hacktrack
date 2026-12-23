import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg';
  tone?: 'dark' | 'light';
  className?: string;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  tone = 'dark',
  className = '',
}) => {
  const iconCls = size === 'sm' ? 'h-5 w-5' : size === 'lg' ? 'h-9 w-9' : 'h-7 w-7';
  const textCls =
    size === 'sm'
      ? 'text-lg tracking-wide'
      : size === 'lg'
        ? 'text-3xl tracking-wider'
        : 'text-2xl tracking-wide';

  return (
    <div className={`inline-flex items-center gap-2 select-none ${className}`}>
      <svg
        viewBox="0 0 36 28"
        fill="none"
        className={`${iconCls} shrink-0 drop-shadow-[0_2px_8px_rgba(124,58,237,0.3)]`}
        aria-hidden="true"
      >
        <path
          d="M11 6L3 14L11 22"
          stroke="url(#htWarmPurple)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M25 6L33 14L25 22"
          stroke="url(#htWarmPurple)"
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M20.5 3.5L15.5 24.5"
          stroke={tone === 'dark' ? '#d97706' : '#fde68a'}
          strokeWidth="3"
          strokeLinecap="round"
        />
        <defs>
          <linearGradient id="htWarmPurple" x1="3" y1="6" x2="33" y2="22" gradientUnits="userSpaceOnUse">
            <stop stopColor={tone === 'dark' ? '#6d28d9' : '#c4b5fd'} />
            <stop offset="1" stopColor={tone === 'dark' ? '#c026d3' : '#a78bfa'} />
          </linearGradient>
        </defs>
      </svg>
      <span
        className={`font-display italic leading-none ${textCls} ${
          tone === 'dark' ? 'text-[#241b35]' : 'text-white'
        }`}
      >
        <span className="font-extrabold">HACK</span>
        <span className={`font-normal ${tone === 'dark' ? 'text-violet-700' : 'text-amber-100'}`}>
          TRACK
        </span>
      </span>
    </div>
  );
};
