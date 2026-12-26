/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        royal: {
          50: '#faf6ea',
          100: '#f1e7cd',
          300: '#d9bc6a',
          500: '#8a6a14',
          600: '#7a5c0e',
          700: '#4a3d1c',
          800: '#1d1a12',
          900: '#121212',
          950: '#070707',
        },
        gold: { 300: '#f0d487', 400: '#e5bd57', 500: '#d4a62a', 600: '#b0861c' },
      },
      fontFamily: {
        display: ['"Cinzel"', '"Amiri"', 'serif'],
        sans: ['"Cairo"', '"Inter"', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
