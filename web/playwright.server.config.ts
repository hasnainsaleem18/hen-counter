import { defineConfig, devices } from '@playwright/test'

const PORT = 4318

/**
 * Tests of the built app together with the real server. Start the server first with `docker compose up -d` in the root
 * folder, then: npm run test:e2e:server
 */
export default defineConfig({
  testDir: './e2e-server',
  // The server allows five new accounts a minute from one address, so a test is not simply tried again.
  retries: 0,
  workers: 1,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    // The Chrome that is installed on the computer, so that nothing has to be downloaded.
    channel: 'chrome',
    baseURL: `http://localhost:${PORT}`,
    // Saved copies of the app are tested in e2e. Here every request has to reach the test.
    serviceWorkers: 'block',
    actionTimeout: 10_000,
    trace: 'retain-on-failure',
    // Recording a trace while the graphics chip is on froze the page on one laptop. Nothing is counted here.
    launchOptions: { args: ['--disable-gpu'] },
  },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    env: { API_URL: process.env.API_URL ?? 'http://127.0.0.1:8000' },
    port: PORT,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
