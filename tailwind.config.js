/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        hygit: {
          bg: '#F4F6FA',
          sidebar: '#FFFFFF',
          card: '#FFFFFF',
          elevated: '#F1F4F9',
          primary: '#3B4BDC',
          success: '#16A34A',
          warning: '#D97706',
          critical: '#DC2626',
          text: '#000000',
          muted: '#64748B',
          border: '#E8EDF5',
        },
      },
      fontFamily: {
        sans: ['Plus Jakarta Sans', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
      boxShadow: {
        card: '8px 8px 20px rgba(163, 177, 198, 0.25), -6px -6px 16px rgba(255, 255, 255, 0.95)',
        'neu-sm': '4px 4px 10px rgba(163, 177, 198, 0.22), -4px -4px 10px rgba(255, 255, 255, 0.95)',
        'neu-inset': 'inset 3px 3px 6px rgba(163, 177, 198, 0.18), inset -3px -3px 6px rgba(255, 255, 255, 0.9)',
      },
    },
  },
  plugins: [],
};
