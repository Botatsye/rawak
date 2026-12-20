import type { Config } from 'tailwindcss'

/**
 * الألوان كلها تمرّ عبر متغيّرات CSS (قنوات RGB) حتى يتبدّل السمتان
 * (الليل الكحلي / النهار الصافي) فوراً دون أي تغيير في أماكن العناصر.
 */
const config: Config = {
  darkMode: 'class',
  content: [
    './src/app/**/*.{ts,tsx}',
    './src/components/**/*.{ts,tsx}',
    './src/lib/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        canvas: 'rgb(var(--bg-canvas) / <alpha-value>)',
        surface: {
          DEFAULT: 'rgb(var(--bg-surface-1) / <alpha-value>)',
          raised: 'rgb(var(--bg-surface-2) / <alpha-value>)',
          hover: 'rgb(var(--bg-surface-3) / <alpha-value>)',
        },
        line: {
          DEFAULT: 'var(--border-default)',
          strong: 'var(--border-strong)',
        },
        ink: {
          DEFAULT: 'rgb(var(--text-primary) / <alpha-value>)',
          soft: 'rgb(var(--text-secondary) / <alpha-value>)',
          muted: 'rgb(var(--text-muted) / <alpha-value>)',
          faint: 'rgb(var(--ink-faint) / <alpha-value>)',
        },
        accent: {
          DEFAULT: 'rgb(var(--accent-primary) / <alpha-value>)',
          hover: 'rgb(var(--accent-primary-hover) / <alpha-value>)',
          text: 'rgb(var(--accent-text) / <alpha-value>)',
        },
        amber: 'rgb(var(--accent-secondary) / <alpha-value>)',
        crimson: {
          DEFAULT: 'rgb(var(--semantic-danger) / <alpha-value>)',
        },
        success: 'rgb(var(--semantic-success) / <alpha-value>)',
        warning: 'rgb(var(--semantic-warning) / <alpha-value>)',
        danger: 'rgb(var(--semantic-danger) / <alpha-value>)',
      },
      fontFamily: {
        arabic: ['var(--font-arabic)', 'Segoe UI', 'Tahoma', 'sans-serif'],
        display: ['var(--font-display)', 'Amiri', 'Times New Roman', 'serif'],
      },
      fontSize: {
        post: ['1rem', { lineHeight: '1.95' }],
        'post-lg': ['1.125rem', { lineHeight: '2' }],
        'display-sm': ['1.375rem', { lineHeight: '1.6' }],
        display: ['1.75rem', { lineHeight: '1.5' }],
        'display-lg': ['2.5rem', { lineHeight: '1.35' }],
        'display-xl': ['3.5rem', { lineHeight: '1.2' }],
      },
      letterSpacing: {
        arabic: '0',
      },
      maxWidth: {
        content: '640px',
        shell: '1280px',
      },
      borderRadius: {
        editorial: '6px',
        arch: '999px 999px 6px 6px',
      },
      transitionTimingFunction: {
        spring: 'cubic-bezier(0.34, 1.56, 0.64, 1)',
        quiet: 'cubic-bezier(0.22, 0.61, 0.36, 1)',
      },
      transitionDuration: {
        120: '120ms',
        180: '180ms',
        320: '320ms',
        520: '520ms',
      },
      keyframes: {
        'fade-in': {
          from: { opacity: '0' },
          to: { opacity: '1' },
        },
        'slide-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        'scale-in': {
          from: { opacity: '0', transform: 'scale(0.94)' },
          to: { opacity: '1', transform: 'scale(1)' },
        },
        'pop-in': {
          from: { opacity: '0', transform: 'translateY(6px) scale(0.96)' },
          to: { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'pulse-dot': {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.35' },
        },
        /* لمعان من اليمين إلى اليسار (اتجاه القراءة العربي) */
        shimmer: {
          from: { transform: 'translateX(120%)' },
          to: { transform: 'translateX(-120%)' },
        },
        'sheen-sweep': {
          '0%': { transform: 'translateX(140%) skewX(-18deg)', opacity: '0' },
          '18%': { opacity: '0.55' },
          '100%': { transform: 'translateX(-140%) skewX(-18deg)', opacity: '0' },
        },
        float: {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-7px)' },
        },
        'arch-glow': {
          '0%, 100%': { opacity: '0.35' },
          '50%': { opacity: '0.7' },
        },
        'spark-out': {
          '0%': { transform: 'translate3d(0,0,0) scale(0.4) rotate(0deg)', opacity: '0' },
          '25%': { opacity: '1' },
          '100%': {
            transform: 'translate3d(var(--sx), var(--sy), 0) scale(1) rotate(90deg)',
            opacity: '0',
          },
        },
        'ring-out': {
          '0%': { transform: 'scale(0.5)', opacity: '0.55' },
          '100%': { transform: 'scale(2.1)', opacity: '0' },
        },
        'icon-pop': {
          '0%': { transform: 'scale(1)' },
          '35%': { transform: 'scale(1.28)' },
          '70%': { transform: 'scale(0.94)' },
          '100%': { transform: 'scale(1)' },
        },
        'roll-up': {
          '0%': { transform: 'translateY(70%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'roll-down': {
          '0%': { transform: 'translateY(-70%)', opacity: '0' },
          '100%': { transform: 'translateY(0)', opacity: '1' },
        },
        'drop-in': {
          '0%': { transform: 'translateY(-6px) scale(0.92)', opacity: '0' },
          '60%': { transform: 'translateY(1px) scale(1.04)', opacity: '1' },
          '100%': { transform: 'translateY(0) scale(1)', opacity: '1' },
        },
        'enter-left': {
          from: { opacity: '0', transform: 'translateX(-18px) scale(0.985)' },
          to: { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        'enter-right': {
          from: { opacity: '0', transform: 'translateX(18px) scale(0.985)' },
          to: { opacity: '1', transform: 'translateX(0) scale(1)' },
        },
        shake: {
          '0%, 100%': { transform: 'translateX(0)' },
          '25%': { transform: 'translateX(-3px)' },
          '50%': { transform: 'translateX(3px)' },
          '75%': { transform: 'translateX(-2px)' },
        },
      },
      animation: {
        'fade-in': 'fade-in 180ms ease-out',
        'slide-up': 'slide-up 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'scale-in': 'scale-in 220ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'pop-in': 'pop-in 220ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'pulse-dot': 'pulse-dot 1.8s ease-in-out infinite',
        shimmer: 'shimmer 1.6s cubic-bezier(0.4, 0, 0.2, 1) infinite',
        'sheen-sweep': 'sheen-sweep 620ms cubic-bezier(0.22, 0.61, 0.36, 1)',
        float: 'float 6s ease-in-out infinite',
        'arch-glow': 'arch-glow 7s ease-in-out infinite',
        'spark-out': 'spark-out 620ms cubic-bezier(0.22, 0.61, 0.36, 1) forwards',
        'ring-out': 'ring-out 620ms cubic-bezier(0.22, 0.61, 0.36, 1) forwards',
        'icon-pop': 'icon-pop 420ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'roll-up': 'roll-up 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'roll-down': 'roll-down 260ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'drop-in': 'drop-in 420ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'enter-left': 'enter-left 320ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        'enter-right': 'enter-right 320ms cubic-bezier(0.34, 1.56, 0.64, 1)',
        shake: 'shake 260ms ease-in-out',
      },
    },
  },
  plugins: [],
}

export default config
