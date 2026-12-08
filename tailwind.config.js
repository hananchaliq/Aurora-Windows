/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        obsidian: '#050508',
        surface: '#14151c',
        elevated: '#1d1f29',
        cyanAurora: '#6bdcff',
        mintAurora: '#47ebb0',
        indigoAurora: '#8f75ff',
        roseAurora: '#ff578a',
      },
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', '"Segoe UI Variable"', '"Segoe UI"', 'system-ui', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'Consolas', 'monospace'],
      },
    },
  },
  plugins: [],
};
