export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        bg: '#171717', card: '#212121', hover: '#2a2a2a', line: '#303030',
        ink: '#ececec', muted: '#9a9a9a', accent: '#10a37f'
      },
      fontFamily: { sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] }
    }
  },
  plugins: []
}
