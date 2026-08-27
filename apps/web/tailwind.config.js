/** @type {import('tailwindcss').Config} */
export default {
  content: ['./src/**/*.{html,js,svelte}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'sans-serif'],
        heading: ['Outfit', 'Inter', 'sans-serif']
      },
      colors: {
        surface: {
          50: '#f8fafc',
          900: '#12161f',
          950: '#090b0e'
        }
      }
    },
  },
  plugins: [],
}
