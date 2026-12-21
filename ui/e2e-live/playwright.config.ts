import { defineConfig, devices } from '@playwright/test'

/**
 * The live suite: one installed portal, given by its address. See README.md.
 * Traces and videos are off on purpose: both would write the session to disk.
 */
const portal = process.env.PORTAL_URL
if (!portal) { throw new Error('Set PORTAL_URL to the address of the portal to check.') }

export default defineConfig({
  outputDir: '../test-results/e2e-live-run',
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  reporter: 'list',
  retries: 0,
  testDir: '.',
  testMatch: '*.live.ts',
  timeout: 60 * 60_000,
  use: { baseURL: portal, headless: process.env.PORTAL_SIGN_IN !== 'person', screenshot: 'off', trace: 'off', video: 'off' },
  workers: 1,
})
