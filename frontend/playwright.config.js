import { defineConfig, devices } from '@playwright/test';

/**
 * Phone checks (npm run e2e): every page at an iPhone's size (and a laptop's), against the
 * real API on the invented demo job (php artisan migrate --seed). Locally,
 * servers already running on :8000 and :5173 are reused.
 */
const ci = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  globalSetup: './e2e/setup.js',
  fullyParallel: true,
  forbidOnly: ci,
  retries: 0,
  reporter: ci ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: 'http://localhost:5173',
    trace: 'off',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'phone', use: { ...devices['iPhone 13'], browserName: 'chromium' } },
    // The phone pages also open on laptops, where their column stays narrow.
    { name: 'laptop', use: { viewport: { width: 1440, height: 900 }, browserName: 'chromium' }, grepInvert: /the phone menu/ },
  ],
  webServer: [
    { command: 'php artisan serve --port 8000', cwd: '../backend', url: 'http://localhost:8000/up', reuseExistingServer: !ci, timeout: 60_000 },
    { command: ci ? 'npx vite preview --port 5173 --strictPort' : 'npm run dev -- --port 5173 --strictPort', url: 'http://localhost:5173', reuseExistingServer: !ci, timeout: 120_000 },
  ],
});
