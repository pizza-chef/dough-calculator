import { test as base, expect, type Locator, type Page, type PageScreenshotOptions } from '@playwright/test'

export { expect }

type ProofTarget = Locator | Page

export type Proof = (
  name: string,
  target?: ProofTarget,
  options?: Pick<PageScreenshotOptions, 'clip' | 'fullPage'>,
) => Promise<string>

type Fixtures = {
  /** Fails the test on any console error / warning or uncaught page error. */
  consoleGuard: void
  /**
   * Takes a screenshot (of an element, or of the page / a clipped region),
   * saves it as `<name>-<project>.png` and attaches it to the test so it ends
   * up in the HTML and JSON reports (and from there in docs/VERIFICATION.md).
   */
  proof: Proof
}

export const test = base.extend<Fixtures>({
  consoleGuard: [
    async ({ page }, use) => {
      const problems: string[] = []
      page.on('console', (msg) => {
        if (msg.type() === 'error' || msg.type() === 'warning') {
          problems.push(`console.${msg.type()}: ${msg.text()}`)
        }
      })
      page.on('pageerror', (err) => problems.push(`pageerror: ${err.message}`))
      await use()
      expect(problems, 'no console errors, warnings or page errors').toEqual([])
    },
    { auto: true },
  ],
  proof: async ({ page }, use, testInfo) => {
    await use(async (name, target = page, options = {}) => {
      const file = testInfo.outputPath(`${name}-${testInfo.project.name}.png`)
      if ('goto' in target) {
        await target.screenshot({ path: file, ...options })
      } else {
        await target.scrollIntoViewIfNeeded()
        await target.screenshot({ path: file })
      }
      await testInfo.attach(name, { path: file, contentType: 'image/png' })
      return file
    })
  },
})
