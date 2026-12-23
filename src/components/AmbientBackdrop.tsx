import React, { useMemo } from 'react';
import { motion } from 'framer-motion';

interface AmbientBackdropProps {
  variant?: 'auth' | 'workspace';
}

interface Particle {
  id: number;
  x: number;
  y: number;
  size: number;
  duration: number;
  delay: number;
  driftX: number;
  driftY: number;
  color: string;
}

export const AmbientBackdrop: React.FC<AmbientBackdropProps> = ({ variant = 'workspace' }) => {
  const particles = useMemo<Particle[]>(() => {
    const colors = [
      'rgba(255, 251, 235, 0.92)', // warm pearl
      'rgba(253, 230, 138, 0.9)',  // sunlight gold
      'rgba(233, 213, 255, 0.88)', // pastel lavender
      'rgba(254, 215, 170, 0.85)', // warm peach
    ];
    return Array.from({ length: 26 }, (_, i) => ({
      id: i,
      x: (i * 17 + 8) % 95,
      y: (i * 23 + 6) % 92,
      size: 3 + (i % 4) * 1.4,
      duration: 8 + (i % 5) * 2.1,
      delay: (i % 6) * 0.5,
      driftX: i % 2 === 0 ? 22 : -22,
      driftY: -28 - (i % 3) * 14,
      color: colors[i % colors.length],
    }));
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 overflow-hidden" aria-hidden="true">
      {/* Desktop supplied artwork with smooth Ken Burns breathing motion */}
      <motion.div
        className="absolute -inset-3 hidden bg-cover bg-center bg-no-repeat md:block"
        style={{
          backgroundImage: "url('/assets/hacktrack-desktop.webp')",
          backgroundPosition: variant === 'auth' ? 'center top' : 'center center',
        }}
        animate={{ scale: [1, 1.04, 1], x: [0, -10, 0] }}
        transition={{ duration: 24, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Mobile supplied artwork */}
      <motion.div
        className="absolute -inset-2 bg-cover bg-top bg-no-repeat md:hidden"
        style={{ backgroundImage: "url('/assets/hacktrack-mobile.webp')" }}
        animate={{ scale: [1, 1.035, 1] }}
        transition={{ duration: 20, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Soft Warm Sunlit Pearl Veil — ZERO dark/black colors! Keeps the IIT Madras sunset glowing & bright */}
      {variant === 'auth' ? (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(255,250,240,0.03) 0%, rgba(255,244,232,0.14) 55%, rgba(254,242,226,0.34) 100%)',
          }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(145deg, rgba(255,249,240,0.28) 0%, rgba(254,242,228,0.22) 50%, rgba(246,238,255,0.28) 100%)',
          }}
        />
      )}

      {/* Drifting warm sunlight & peach-lavender glow orbs */}
      <motion.div
        className="absolute -left-24 top-12 h-80 w-80 rounded-full bg-amber-200/35 blur-[90px]"
        animate={{ x: [0, 65, 0], y: [0, 40, 0], scale: [1, 1.18, 1] }}
        transition={{ duration: 15, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute -right-24 top-1/3 h-96 w-96 rounded-full bg-violet-200/35 blur-[100px]"
        animate={{ x: [0, -60, 0], y: [0, -42, 0], scale: [1, 1.16, 1] }}
        transition={{ duration: 17, repeat: Infinity, ease: 'easeInOut' }}
      />
      <motion.div
        className="absolute bottom-6 left-1/3 h-72 w-72 rounded-full bg-rose-200/30 blur-[95px]"
        animate={{ x: [0, 44, -22, 0], y: [0, -30, 12, 0] }}
        transition={{ duration: 19, repeat: Infinity, ease: 'easeInOut' }}
      />

      {/* Elegant rotating sunlit orbital ring */}
      <motion.svg
        viewBox="0 0 800 800"
        className="absolute left-1/2 top-1/2 h-[112vmin] w-[112vmin] -translate-x-1/2 -translate-y-1/2 opacity-35"
        animate={{ rotate: 360 }}
        transition={{ duration: 85, repeat: Infinity, ease: 'linear' }}
      >
        <defs>
          <linearGradient id="htOrbitWarm" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="rgba(255,251,235,0.95)" />
            <stop offset="50%" stopColor="rgba(251,191,36,0.55)" />
            <stop offset="100%" stopColor="rgba(255,255,255,0)" />
          </linearGradient>
        </defs>
        <ellipse
          cx="400"
          cy="400"
          rx="340"
          ry="175"
          fill="none"
          stroke="url(#htOrbitWarm)"
          strokeWidth="1.5"
          strokeDasharray="10 14"
        />
        <circle cx="740" cy="400" r="5" fill="#fffbeb" />
      </motion.svg>

      {/* Soft diagonal sunlit shimmer sweep */}
      <motion.div
        className="absolute -inset-x-1/2 top-0 h-[180%] w-[200%]"
        style={{
          background:
            'linear-gradient(115deg, transparent 43%, rgba(255,255,255,0.16) 50%, transparent 57%)',
        }}
        animate={{ x: ['-28%', '28%'] }}
        transition={{ duration: 14, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }}
      />

      {/* Floating warm pearl & sunlit gold sparkles */}
      {particles.map((p) => (
        <motion.span
          key={p.id}
          style={{
            left: `${p.x}%`,
            top: `${p.y}%`,
            width: p.size,
            height: p.size,
            backgroundColor: p.color,
            boxShadow: `0 0 ${p.size * 3.5}px ${p.color}`,
          }}
          className="absolute rounded-full"
          animate={{
            x: [0, p.driftX, 0],
            y: [0, p.driftY, 0],
            opacity: [0.3, 0.98, 0.3],
            scale: [0.85, 1.4, 0.85],
          }}
          transition={{
            duration: p.duration,
            delay: p.delay,
            repeat: Infinity,
            ease: 'easeInOut',
          }}
        />
      ))}
    </div>
  );
};
