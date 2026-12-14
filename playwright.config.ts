import { defineConfig } from '@playwright/test'
import { projects } from './playwright.projects.ts'

// PROOF=1 (set by `npm run verify`) records a video of every test for the
// verification report; normal runs keep videos only for failures.
const proof = !!process.env.PROOF

export default defineConfig({
  testDir: './e2e',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: 0,
  workers: process.env.CI ? 2 : undefined,
  outputDir: 'test-results/e2e',
  // The JSON results feed scripts/verification-report.mjs (npm run verify).
  reporter: [
    ['list'],
    ['html', { open: 'never', outputFolder: 'playwright-report' }],
    ['json', { outputFile: 'test-results/playwright.json' }],
  ],
  use: {
    baseURL: 'http://localhost:4173/dough-calculator/',
    locale: 'en-US',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    video: proof ? 'on' : 'retain-on-failure',
  },
  projects,
  webServer: {
    command: 'npm run build && npm run preview -- --port 4173 --strictPort',
    url: 'http://localhost:4173/dough-calculator/',
    reuseExistingServer: false,
    timeout: 180_000,
    stdout: 'ignore',
    stderr: 'pipe',
  },
})
