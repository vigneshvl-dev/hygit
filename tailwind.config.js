/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        hygit: {
          bg: '#080B12',
          sidebar: '#0D111B',
          card: '#121826',
          elevated: '#192233',
          primary: '#00C2FF',
          success: '#22C55E',
          warning: '#F59E0B',
          critical: '#EF4444',
          text: '#F5F7FA',
          muted: '#8994A8',
          border: '#253044',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'Menlo', 'Monaco', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
