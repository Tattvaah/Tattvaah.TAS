/** @type {import('tailwindcss').Config} */
export default {
  darkMode: ['selector', '[data-theme="dark"]'],
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        canvas: 'var(--canvas)',
        surface: 'var(--surface)',
        'surface-2': 'var(--surface-2)',
        line: 'var(--line)',
        'line-strong': 'var(--line-strong)',
        pine: 'var(--pine)',
        'pine-700': 'var(--pine-700)',
        'pine-soft': 'var(--pine-soft)',
        gold: 'var(--gold)',
        accent: 'var(--accent)',
        ink: 'var(--text)',
        muted: 'var(--text-2)',
        faint: 'var(--text-3)',
        ok: 'var(--ok)',
        'ok-soft': 'var(--ok-soft)',
        warn: 'var(--warn)',
        'warn-soft': 'var(--warn-soft)',
        bad: 'var(--bad)',
        'bad-soft': 'var(--bad-soft)',
        'bad-line': 'var(--bad-line)',
      },
      fontFamily: {
        sans: ['Inter', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      boxShadow: {
        sm2: '0 1px 2px rgba(16,40,30,.04)',
        card: '0 2px 6px rgba(16,40,30,.05), 0 10px 26px -14px rgba(16,40,30,.12)',
        lg2: '0 8px 26px -8px rgba(16,40,30,.14), 0 20px 44px -20px rgba(16,40,30,.18)',
      },
      maxWidth: { content: '920px' },
      transitionTimingFunction: { swift: 'cubic-bezier(.4,0,.2,1)' },
    },
  },
  plugins: [],
}
