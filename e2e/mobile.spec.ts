import type { Locator } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { chooseType, openApp, openMoreIngredients, saveDough, setField } from './helpers.ts'

const SIZES = [
  { width: 320, height: 568 },
  { width: 375, height: 812 },
]

const CONTROLS = 'button, input, summary, a[href]'

for (const size of SIZES) {
  const label = `${size.width}x${size.height}`

  test(`FR-18 mobile layout at ${size.width} × ${size.height}: no horizontal scroll, 44 px targets, 16 px inputs, bar never hides a control`, async ({
    page,
    proof,
  }) => {
    await page.setViewportSize(size)
    await openApp(page)
    // Show as many controls as possible: preferment fields, extras, a saved entry.
    await chooseType(page, 'Poolish')
    await openMoreIngredients(page)
    await saveDough(page, 'Layout check')
    await page.evaluate(() => window.scrollTo(0, 0))

    // Viewport meta: device width, safe areas, pinch-zoom not disabled.
    const viewport = await page.locator('meta[name="viewport"]').getAttribute('content')
    expect(viewport).toBe('width=device-width, initial-scale=1, viewport-fit=cover')

    // No horizontal scrolling.
    const widths = await page.evaluate(() => ({
      doc: document.documentElement.scrollWidth,
      body: document.body.scrollWidth,
      inner: window.innerWidth,
    }))
    expect(widths.inner).toBe(size.width)
    expect(widths.doc).toBeLessThanOrEqual(widths.inner)
    expect(widths.body).toBeLessThanOrEqual(widths.inner)

    // Every visible button, input, summary and link is at least 44 × 44 px.
    const sizes = await page.evaluate((selector) => {
      return [...document.querySelectorAll<HTMLElement>(selector)]
        .filter((el) => el.getClientRects().length > 0 && getComputedStyle(el).visibility !== 'hidden')
        .map((el) => {
          const r = el.getBoundingClientRect()
          const name = el.getAttribute('aria-label') ?? el.id ?? ''
          return { what: `${el.tagName.toLowerCase()} ${name || el.textContent?.trim().slice(0, 30)}`, w: r.width, h: r.height }
        })
    }, CONTROLS)
    expect(sizes.length).toBeGreaterThan(40)
    const tooSmall = sizes.filter((s) => s.w < 44 || s.h < 44)
    expect(tooSmall, 'controls smaller than 44 × 44 px').toEqual([])

    // Inputs use at least a 16 px font (no iOS zoom on focus).
    const fontSizes = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLInputElement>('input[type="text"]')].map((i) => parseFloat(getComputedStyle(i).fontSize)),
    )
    expect(fontSizes.length).toBeGreaterThan(10)
    for (const px of fontSizes) expect(px).toBeGreaterThanOrEqual(16)

    // The sticky bar sits at the bottom of the screen while the inputs scroll.
    const bar = page.getByTestId('summary-bar')
    const barBox = await bar.boundingBox()
    expect(barBox).not.toBeNull()
    expect(Math.round(barBox!.y + barBox!.height)).toBe(size.height)
    await expect(bar).toContainText('Flour')
    await proof(`FR-18-${label}-top`, page)

    // Scrolling to each control (from the top, like a user tapping it, and by
    // keyboard focus) leaves it uncovered: the element at its centre is the control.
    const controls = page.locator(CONTROLS)
    const count = await controls.count()
    const covered: string[] = []
    let checked = 0
    for (let i = 0; i < count; i++) {
      const control = controls.nth(i)
      if (!(await control.isVisible())) continue
      for (const how of ['scroll', 'focus'] as const) {
        await page.evaluate(() => window.scrollTo(0, 0))
        if (how === 'scroll') await control.scrollIntoViewIfNeeded()
        else await control.focus()
        const hit = await control.evaluate((el) => {
          const r = el.getBoundingClientRect()
          const found = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2)
          return found && (found === el || el.contains(found)) ? null : (found?.outerHTML.slice(0, 80) ?? 'nothing')
        })
        if (hit) covered.push(`${how} #${i} ${await control.evaluate((el) => el.outerHTML.slice(0, 80))} → ${hit}`)
        checked++
      }
    }
    expect(checked).toBeGreaterThan(80)
    expect(covered, 'controls covered after scrolling to them').toEqual([])

    // Top, middle and bottom of the page.
    const maxScroll = await page.evaluate(() => document.documentElement.scrollHeight - window.innerHeight)
    expect(maxScroll).toBeGreaterThan(0)
    await page.evaluate((y) => window.scrollTo(0, y), Math.round(maxScroll / 2))
    await proof(`FR-18-${label}-middle`, page)
    await page.evaluate((y) => window.scrollTo(0, y), maxScroll)
    // At the bottom the bar has settled above the results and covers nothing.
    const settled = await bar.boundingBox()
    expect(settled!.y + settled!.height).toBeLessThan(size.height)
    await proof(`FR-18-${label}-bottom`, page)
  })
}

test('FR-18 the summary bar shows the largest possible totals in full at 320 px (100 × 2000 g, 10% residue)', async ({
  page,
  proof,
}) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openApp(page)
  await setField(page, 'Number of dough balls', '100')
  await setField(page, 'Dough ball weight', '2000')
  await setField(page, 'Bowl residue', '10')
  const bar = page.getByTestId('summary-bar')
  // The largest flour (50% hydration), and the widest bar overall: 6-digit flour
  // and water with 4-digit salt and yeast (100% hydration, 5% salt, 3% yeast).
  const cases = [
    { name: '50-percent', hydration: '50', salt: '2.8', yeast: '0.3', values: ['143697 g', '71848 g', '4024 g', '431 g'] },
    { name: 'widest', hydration: '100', salt: '5', yeast: '3', values: ['105769 g', '105769 g', '5288 g', '3173 g'] },
  ]
  for (const { name, hydration, salt, yeast, values } of cases) {
    await setField(page, 'Hydration', hydration)
    await setField(page, 'Salt', salt)
    await setField(page, 'Yeast (IDY)', yeast)
    await expect(bar.locator('dd')).toHaveText(values)
    await expectBarFits(bar)
    // 5 or more characters before the unit: the compact size.
    await expect(bar).toHaveAttribute('data-compact', 'true')
    await proof(`FR-18-320-summary-bar-${name}-totals`, bar)
  }
})

/** Nothing in the summary bar is clipped or spills over, and the bar and its arrow stay inside the screen. */
async function expectBarFits(bar: Locator) {
  // The text of each value fits inside its own cell.
  const overflow = await bar.locator('dd').evaluateAll((cells) =>
    cells
      .map((dd) => {
        const range = document.createRange()
        range.selectNodeContents(dd)
        const text = range.getBoundingClientRect()
        const cell = dd.getBoundingClientRect()
        return {
          text: dd.textContent,
          scroll: dd.scrollWidth,
          client: dd.clientWidth,
          fits: text.left >= cell.left - 0.5 && text.right <= cell.right + 0.5,
        }
      })
      .filter((c) => c.scroll > c.client || !c.fits),
  )
  expect(overflow, 'summary bar values wider than their column').toEqual([])
  await expect(bar).not.toContainText('…')
  // The bar itself, with its arrow, stays inside the screen.
  const fit = await bar.evaluate((nav) => {
    const link = nav.querySelector('a')!
    const items = nav.querySelector('.items')!
    const go = nav.querySelector('.go')!.getBoundingClientRect()
    return {
      link: link.scrollWidth <= link.clientWidth,
      items: items.scrollWidth <= items.clientWidth,
      go: go.right <= window.innerWidth,
      page: document.documentElement.scrollWidth <= window.innerWidth,
    }
  })
  expect(fit).toEqual({ link: true, items: true, go: true, page: true })
}

/** Computed font sizes (px) of each summary value and its "g" unit. */
function barFontSizes(bar: Locator) {
  return bar.locator('dd').evaluateAll((cells) =>
    cells.map((dd) => {
      const unit = dd.querySelector('.unit')
      return {
        text: dd.textContent,
        value: parseFloat(getComputedStyle(dd).fontSize),
        unit: unit ? parseFloat(getComputedStyle(unit).fontSize) : null,
      }
    }),
  )
}

for (const size of SIZES) {
  test(`FR-18 with normal totals the summary bar is full size (16 px values, unit at least 12 px) at ${size.width} × ${size.height}`, async ({
    page,
    proof,
  }) => {
    await page.setViewportSize(size)
    await openApp(page)
    const bar = page.getByTestId('summary-bar')
    await expect(bar.locator('dd')).toHaveText(['595 g', '387 g', '16.7 g', '1.78 g'])
    await expect(bar).toHaveAttribute('data-compact', 'false')
    for (const cell of await barFontSizes(bar)) {
      expect(cell.value, cell.text!).toBeGreaterThanOrEqual(16)
      expect(cell.unit, cell.text!).toBeGreaterThanOrEqual(12)
    }
    await expectBarFits(bar)
    await proof(`FR-18-${size.width}-summary-bar-default-totals-full-size`, bar)
  })
}

test('FR-18 the summary bar shrinks only when a total has 5 or more characters (9994 g stays full size, 10470 g shrinks)', async ({
  page,
  proof,
}) => {
  await openApp(page)
  await page.setViewportSize({ width: 375, height: 812 })
  const bar = page.getByTestId('summary-bar')
  await setField(page, 'Dough ball weight', '800')
  await setField(page, 'Number of dough balls', '21')
  await expect(bar.locator('[data-item="flour"] dd')).toHaveText('9994 g')
  await expect(bar).toHaveAttribute('data-compact', 'false')
  for (const cell of await barFontSizes(bar)) expect(cell.value, cell.text!).toBeGreaterThanOrEqual(16)
  await expectBarFits(bar)
  await proof('FR-18-375-summary-bar-4-digit-flour-full-size', bar)

  await setField(page, 'Number of dough balls', '22')
  await expect(bar.locator('[data-item="flour"] dd')).toHaveText('10470 g')
  await expect(bar).toHaveAttribute('data-compact', 'true')
  for (const cell of await barFontSizes(bar)) expect(cell.value, cell.text!).toBeLessThan(16)
  await expectBarFits(bar)
  await proof('FR-18-375-summary-bar-5-digit-flour-compact', bar)
})

test('FR-18 the summary bar also shrinks when shorter totals would overflow (320 px, very wide font)', async ({ page, proof }) => {
  await page.setViewportSize({ width: 320, height: 568 })
  await openApp(page)
  // A font wider than any the app ships with: Verdana (DejaVu Sans on Linux)
  // with extra letter spacing. At full size these values need about 268 px of
  // the 236 px there is at 320 px; compact, about 204 px.
  await page.addStyleTag({ content: `.summary-bar dd { font-family: Verdana, 'DejaVu Sans', sans-serif; letter-spacing: 0.1em; }` })
  const bar = page.getByTestId('summary-bar')
  await setField(page, 'Dough ball weight', '800')
  await setField(page, 'Number of dough balls', '21')
  await expect(bar.locator('dd')).toHaveText(['9994 g', '6496 g', '280 g', '30.0 g'])
  // Every total is shorter than 5 characters, but at full size they would not fit.
  await expect(bar).toHaveAttribute('data-compact', 'true')
  await expectBarFits(bar)
  await proof('FR-18-320-summary-bar-wide-font-compact', bar)
  // With room again (a wider screen) the bar goes back to full size.
  await page.setViewportSize({ width: 375, height: 812 })
  await expect(bar).toHaveAttribute('data-compact', 'false')
  for (const cell of await barFontSizes(bar)) expect(cell.value, cell.text!).toBeGreaterThanOrEqual(16)
  await expectBarFits(bar)
})
