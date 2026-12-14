import { devices, type Project } from '@playwright/test'

// The Playwright projects, shared by playwright.config.ts (local build) and
// playwright.live.config.ts (the deployed site). metadata is copied into the
// JSON results, where scripts/verification-report.mjs reads it.
export const projects: Project[] = [
  {
    name: 'mobile',
    metadata: { viewport: '375 × 812', deviceScaleFactor: 2 },
    use: {
      browserName: 'chromium',
      viewport: { width: 375, height: 812 },
      isMobile: true,
      hasTouch: true,
      deviceScaleFactor: 2,
    },
  },
  {
    name: 'desktop',
    metadata: { viewport: '1280 × 800', deviceScaleFactor: 1 },
    use: {
      ...devices['Desktop Chrome'],
      viewport: { width: 1280, height: 800 },
      deviceScaleFactor: 1,
    },
  },
]
