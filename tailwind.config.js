/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: ['class', '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        royal: { 50: '#f5f0fb', 100: '#e6d9f5', 300: '#a77fd6', 500: '#6b2fb3', 600: '#55238f', 700: '#431b73', 800: '#2e1252', 900: '#1d0a37', 950: '#12061f' },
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
