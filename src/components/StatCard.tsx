import React, { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { LucideIcon } from 'lucide-react';

interface StatCardProps {
  label: string;
  value: number;
  suffix?: string;
  hint?: string;
  icon: LucideIcon;
  tone?: 'blue' | 'emerald' | 'amber' | 'rose' | 'violet' | 'cyan';
  onClick?: () => void;
}

const TONE_MAP = {
  blue: {
    iconBg: 'from-violet-100 to-purple-50 border-violet-200 text-violet-700',
    glow: 'hover:shadow-[0_14px_32px_-8px_rgba(124,58,237,0.22)]',
  },
  emerald: {
    iconBg: 'from-emerald-100 to-teal-50 border-emerald-200 text-emerald-700',
    glow: 'hover:shadow-[0_14px_32px_-8px_rgba(5,150,105,0.22)]',
  },
  amber: {
    iconBg: 'from-amber-100 to-orange-50 border-amber-200 text-amber-700',
    glow: 'hover:shadow-[0_14px_32px_-8px_rgba(217,119,6,0.25)]',
  },
  rose: {
    iconBg: 'from-rose-100 to-pink-50 border-rose-200 text-rose-700',
    glow: 'hover:shadow-[0_14px_32px_-8px_rgba(225,29,72,0.22)]',
  },
  violet: {
    iconBg: 'from-fuchsia-100 to-violet-50 border-fuchsia-200 text-fuchsia-700',
    glow: 'hover:shadow-[0_14px_32px_-8px_rgba(192,38,211,0.22)]',
  },
  cyan: {
    iconBg: 'from-orange-100 to-amber-50 border-orange-200 text-orange-700',
    glow: 'hover:shadow-[0_14px_32px_-8px_rgba(234,88,12,0.22)]',
  },
};

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  suffix = '',
  hint,
  icon: Icon,
  tone = 'blue',
  onClick,
}) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let frame = 0;
    const duration = 520;
    const start = performance.now();
    const from = displayValue;

    const tick = (now: number) => {
      const progress = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - progress, 3);
      setDisplayValue(Math.round(from + (value - from) * eased));
      if (progress < 1) frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  const style = TONE_MAP[tone];

  return (
    <motion.div
      whileHover={{ y: -5, scale: 1.02 }}
      whileTap={{ scale: 0.99 }}
      transition={{ type: 'spring', stiffness: 360, damping: 24 }}
      onClick={onClick}
      className={`gradient-border-card group overflow-hidden p-4 sm:p-5 transition-shadow duration-300 ${style.glow} ${
        onClick ? 'cursor-pointer' : ''
      }`}
    >
      <div className="pointer-events-none absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r from-violet-400/75 via-fuchsia-400/65 to-amber-400/75" />
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-bold uppercase tracking-wider text-[#6d5f80]">{label}</p>
          <p className="mt-2 font-display text-2xl font-bold tracking-tight text-[#241b35] sm:text-3xl">
            {displayValue}
            <span className="text-lg font-semibold text-amber-600">{suffix}</span>
          </p>
          {hint && <p className="mt-1.5 truncate text-xs text-[#6d5f80]">{hint}</p>}
        </div>
        <div
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border bg-gradient-to-br shadow-sm transition-transform duration-300 group-hover:scale-105 ${style.iconBg}`}
        >
          <Icon className="h-5 w-5" />
        </div>
      </div>
    </motion.div>
  );
};
