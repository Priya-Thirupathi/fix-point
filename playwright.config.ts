import { defineConfig } from '@playwright/test'

// Runs inside the app container (Chromium is baked into the image), against the dev server
// that `docker compose up` already started. Tests share the dev database, so run one at a time.
export default defineConfig({
  testDir: 'e2e',
  // Resets the dev database (npm run db:reset) so every run starts from the same 6 open slots.
  globalSetup: './e2e/global-setup.ts',
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  // `next dev` compiles each route on its first request, which can take a few seconds.
  timeout: 60_000,
  use: {
    baseURL: 'http://localhost:3000',
    browserName: 'chromium',
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 3,
    isMobile: true,
    hasTouch: true,
    navigationTimeout: 45_000,
    trace: 'retain-on-failure',
    video: 'retain-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: 'http://localhost:3000',
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
