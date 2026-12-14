import { defineConfig } from '@playwright/test'
import { projects } from './playwright.projects.ts'

// FR-23 live checks (`npm run verify:live`): the deployed site on GitHub
// Pages, not a local build, so there is no webServer. LIVE_URL overrides the
// address (the deploy workflow's smoke job passes the deployed page_url), and
// EXPECTED_SHA turns on the build-stamp check.
export const DEFAULT_LIVE_URL = 'https://pizza-chef.github.io/dough-calculator/'
const liveUrl = process.env.LIVE_URL?.trim() || DEFAULT_LIVE_URL
// A trailing slash, so './' and relative paths stay under the app's base path.
const baseURL = liveUrl.endsWith('/') ? liveUrl : `${liveUrl}/`

export default defineConfig({
  testDir: './e2e-live',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  // The Pages CDN can serve an older copy for a short while after a deploy.
  retries: 2,
  workers: process.env.CI ? 2 : undefined,
  outputDir: 'test-results/live',
  // The JSON results feed scripts/verification-report.mjs (npm run verify:all).
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/live-results.json' }],
  ],
  // Copied into the JSON results for the report.
  metadata: { liveUrl: baseURL, expectedSha: process.env.EXPECTED_SHA?.trim() || null },
  use: {
    baseURL,
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects,
})
