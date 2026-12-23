/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Inter"', 'system-ui', 'sans-serif'],
        display: ['"Space Grotesk"', '"Plus Jakarta Sans"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      colors: {
        ht: {
          bg: '#060c1f',
          surface: '#0b1430',
          panel: '#101d42',
          blue: '#2563eb',
          sky: '#38bdf8',
          cyan: '#22d3ee',
          violet: '#7c3aed',
          purple: '#a78bfa',
          sunset: '#f59e0b',
          emerald: '#10b981',
          rose: '#f43f5e',
        },
      },
      boxShadow: {
        glow: '0 0 32px -8px rgba(56, 189, 248, 0.35)',
        violetGlow: '0 0 36px -8px rgba(139, 92, 246, 0.42)',
        glass: '0 12px 40px -12px rgba(3, 8, 28, 0.65), inset 0 1px 0 0 rgba(255, 255, 255, 0.1)',
      },
      backgroundImage: {
        'ht-gradient': 'linear-gradient(135deg, #2563eb 0%, #6366f1 55%, #8b5cf6 100%)',
        'ht-glow': 'radial-gradient(circle at top, rgba(56,189,248,0.18), transparent 60%)',
      },
      animation: {
        'float-slow': 'floatSlow 8s ease-in-out infinite',
        'pulse-soft': 'pulseSoft 4s ease-in-out infinite',
        shimmer: 'shimmer 2.4s linear infinite',
      },
      keyframes: {
        floatSlow: {
          '0%, 100%': { transform: 'translateY(0px)' },
          '50%': { transform: 'translateY(-10px)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '0.55' },
          '50%': { opacity: '1' },
        },
        shimmer: {
          '0%': { backgroundPosition: '-200% 0' },
          '100%': { backgroundPosition: '200% 0' },
        },
      },
    },
  },
  plugins: [],
};
