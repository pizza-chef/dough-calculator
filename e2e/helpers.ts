import type { Locator, Page, TestInfo } from '@playwright/test'

export type Field =
  | 'Number of dough balls'
  | 'Dough ball weight'
  | 'Bowl residue'
  | 'Hydration'
  | 'Whole wheat'
  | 'Salt'
  | 'Yeast (IDY)'
  | 'Final-mix yeast (IDY)'
  | 'Oil'
  | 'Sugar / honey'
  | 'Diastatic malt'
  | 'Preferment flour'
  | 'Preferment yeast (IDY)'

export const field = (page: Page, label: Field): Locator => page.getByLabel(label, { exact: true })

/** Types a value into a field (like a user, replacing the text) and leaves the field. */
export async function setField(page: Page, label: Field, value: string): Promise<void> {
  const input = field(page, label)
  if (['Oil', 'Sugar / honey', 'Diastatic malt'].includes(label)) await openMoreIngredients(page)
  await input.fill(value)
  await input.blur()
}

export async function openMoreIngredients(page: Page): Promise<void> {
  const details = page.locator('details.more')
  if (!(await details.evaluate((el) => (el as HTMLDetailsElement).open))) {
    await page.getByText('More ingredients').click()
  }
}

export async function chooseType(page: Page, name: 'Direct' | 'Poolish' | 'Biga'): Promise<void> {
  await page.getByRole('radio', { name }).check()
}

export type Card = 'totals-card' | 'preferment-card' | 'final-mix-card'

export const card = (page: Page, id: Card): Locator => page.getByTestId(id)

/** The value cell of a result row, e.g. row(page, 'totals-card', 'water'). */
export const row = (page: Page, id: Card, key: string): Locator => card(page, id).locator(`[data-row="${key}"] dd`)

/** Taps on touch devices, clicks elsewhere. */
export async function press(locator: Locator, testInfo: TestInfo): Promise<void> {
  if (testInfo.project.use.hasTouch) await locator.tap()
  else await locator.click()
}

/** Opens the app (every test gets a fresh browser context, so storage starts empty). */
export async function openApp(page: Page): Promise<void> {
  await page.goto('./')
  await page.getByRole('heading', { level: 1, name: 'Dough Calculator' }).waitFor()
}

/** Saves the current dough under a name using the in-page form. */
export async function saveDough(page: Page, name: string): Promise<void> {
  await page.getByRole('button', { name: 'Save current dough' }).click()
  const input = page.getByLabel('Name', { exact: true })
  await input.fill(name)
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await page.locator('[data-testid="saved-entry"] .name', { hasText: name }).first().waitFor()
}

export const savedNames = (page: Page): Promise<string[]> =>
  page.locator('[data-testid="saved-entry"] .name').allTextContents()

/** The Formula input card (hydration, whole wheat, salt, yeast, more ingredients). */
export function formulaCard(page: Page): Locator {
  return page.locator('section.card', { has: page.getByRole('heading', { name: 'Formula' }) })
}
