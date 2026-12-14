import { test as base, expect, type Locator, type Page } from '@playwright/test'

export { expect }

type ProofTarget = Locator | Page

export interface ProofOptions {
  /** For an element: also capture this many CSS pixels around it (the element is centred first). */
  padding?: number
}

export type Proof = (name: string, target?: ProofTarget, options?: ProofOptions) => Promise<string>

type Fixtures = {
  /** Fails the test on any console error / warning or uncaught page error, in any page of the test. */
  consoleGuard: void
  /**
   * Takes a screenshot (of an element, or of the visible page), saves it as
   * `<name>-<project>.png` and attaches it to the test so it ends up in the
   * HTML and JSON reports (and from there in docs/VERIFICATION.md).
   */
  proof: Proof
}

export const test = base.extend<Fixtures>({
  consoleGuard: [
    // Listens on the browser context, so pages a test opens itself (a second tab) are covered too.
    async ({ context }, use) => {
      const problems: string[] = []
      context.on('console', (msg) => {
        if (msg.type() === 'error' || msg.type() === 'warning') {
          problems.push(`console.${msg.type()}: ${msg.text()}`)
        }
      })
      context.on('weberror', (err) => problems.push(`pageerror: ${err.error().message}`))
      await use()
      expect(problems, 'no console errors, warnings or page errors').toEqual([])
    },
    { auto: true },
  ],
  proof: async ({ page }, use, testInfo) => {
    await use(async (name, target = page, options = {}) => {
      const file = testInfo.outputPath(`${name}-${testInfo.project.name}.png`)
      if ('goto' in target) {
        await target.screenshot({ path: file })
      } else if (options.padding !== undefined) {
        const pad = options.padding
        await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
        const box = await target.boundingBox()
        if (!box) throw new Error(`proof ${name}: element is not visible`)
        const viewport = page.viewportSize()!
        const x = Math.max(0, box.x - pad)
        const y = Math.max(0, box.y - pad)
        await page.screenshot({
          path: file,
          clip: {
            x,
            y,
            width: Math.min(viewport.width, box.x + box.width + pad) - x,
            height: Math.min(viewport.height, box.y + box.height + pad) - y,
          },
        })
      } else {
        await target.scrollIntoViewIfNeeded()
        await target.screenshot({ path: file })
      }
      await testInfo.attach(name, { path: file, contentType: 'image/png' })
      return file
    })
  },
})
