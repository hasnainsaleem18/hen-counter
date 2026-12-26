import { defineConfig, devices } from '@playwright/test'

const PORT = 4317

/** Tests of the built app in a real browser: npx playwright test */
export default defineConfig({
  testDir: './e2e',
  // Counting uses several processor cores: two tests at once would only slow each other down.
  workers: 1,
  timeout: 240_000,
  expect: { timeout: 10_000 },
  forbidOnly: !!process.env.CI,
  reporter: 'list',
  use: {
    ...devices['Pixel 7'],
    // The Chrome that is installed on the computer, so that nothing has to be downloaded.
    channel: 'chrome',
    baseURL: `http://localhost:${PORT}`,
    // The graphics chip of each computer is another one. The tests that need one pretend to have it.
    launchOptions: { args: ['--disable-gpu'] },
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `npx vite build && npx vite preview --port ${PORT} --strictPort`,
    // Nobody answers there: these tests work without the server of the accounts.
    env: { API_URL: 'http://127.0.0.1:9' },
    port: PORT,
    timeout: 120_000,
    reuseExistingServer: false,
  },
})
