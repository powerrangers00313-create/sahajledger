/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,ts,jsx,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: {
          50: '#f0f4f8',
          100: '#d9e2ec',
          700: '#1e3a5f',
          800: '#142d4c',
          900: '#0f2942',
          950: '#0a1c2e',
        },
      },
    },
  },
  plugins: [],
};
