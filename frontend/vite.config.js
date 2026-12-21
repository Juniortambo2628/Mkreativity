import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

// In development the API runs beside this app (cd backend && php artisan serve);
// when deployed, both are served from one domain.
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    proxy: { '/api': { target: 'http://127.0.0.1:8000', changeOrigin: true } },
  },
  // npm test: the pages render in jsdom, in still mode (?shot=1, no motion).
  test: {
    environment: 'jsdom',
    environmentOptions: { jsdom: { url: 'http://localhost/?shot=1' } },
    setupFiles: ['./src/test/setup.js'],
    // The phone checks (e2e/) run in Playwright: npm run e2e.
    exclude: ['e2e/**', 'node_modules/**'],
  },
});
