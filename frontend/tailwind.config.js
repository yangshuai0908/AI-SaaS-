/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{vue,js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        brand: {
          50: '#eef4ff',
          100: '#dbe6ff',
          500: '#3b6cf0',
          600: '#2f58d6',
          700: '#2647ad',
        },
        ink: {
          900: '#172033',
          700: '#35405a',
          500: '#64708a',
          200: '#e7ebf3',
          50: '#f5f7fb',
        },
      },
      boxShadow: {
        card: '0 2px 12px rgba(23, 32, 51, 0.06)',
      },
      borderRadius: {
        xl: '14px',
      },
    },
  },
  plugins: [],
}
