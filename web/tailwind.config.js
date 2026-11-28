/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Noto Sans Georgian"', 'Inter', 'system-ui', 'sans-serif'],
      },
      colors: {
        radar: {
          bg: '#070b14',
          surface: '#0f172a',
          card: '#111b2e',
          border: '#1e293b',
          emerald: '#10b981',
          cyan: '#06b6d4',
        },
      },
      boxShadow: {
        glow: '0 0 28px -6px rgba(16, 185, 129, 0.35)',
      },
    },
  },
  plugins: [],
};
