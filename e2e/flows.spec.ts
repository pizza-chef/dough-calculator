// Multi-step flows. Each saves a numbered screenshot sequence (step-1, step-2, …);
// with PROOF=1 every test also records a video for the verification report.
import type { Page } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { card, chooseType, field, formulaCard, openApp, row, saveDough, savedNames, setField } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await openApp(page)
})

test('FR-13 poolish and biga each remember their own preferment settings', async ({ page, proof }) => {
  const prefInputs = page.getByTestId('preferment-inputs')
  const pct = field(page, 'Preferment flour')
  const yeast = field(page, 'Preferment yeast (IDY)')

  // Poolish → Biga → Poolish
  await chooseType(page, 'Poolish')
  await setField(page, 'Preferment flour', '40')
  await setField(page, 'Preferment yeast (IDY)', '0.2')
  await setField(page, 'Hydration', '68')
  await expect(row(page, 'preferment-card', 'flour')).toHaveText('234 g')
  await proof('FR-13-step-1-poolish-set-to-40-percent', prefInputs)

  await chooseType(page, 'Biga')
  await expect(pct).toHaveValue('50')
  await expect(yeast).toHaveValue('0.4')
  await proof('FR-13-step-2-biga-shows-its-own-defaults-50-percent', prefInputs)
  await setField(page, 'Preferment flour', '70')
  await expect(card(page, 'preferment-card').getByText('70% of the flour')).toBeVisible()
  await proof('FR-13-step-3-biga-set-to-70-percent', prefInputs)

  await chooseType(page, 'Poolish')
  await expect(pct).toHaveValue('40')
  await expect(yeast).toHaveValue('0.2')
  await expect(field(page, 'Hydration')).toHaveValue('68')
  await expect(card(page, 'preferment-card').getByText('40% of the flour')).toBeVisible()
  await proof('FR-13-step-4-back-to-poolish-40-percent-kept', prefInputs)

  // Poolish → Direct → Biga
  await chooseType(page, 'Direct')
  await expect(prefInputs).toHaveCount(0)
  await expect(field(page, 'Hydration')).toHaveValue('68')
  await expect(page.getByRole('radio', { name: 'Direct' })).toBeChecked()
  await proof(
    'FR-13-step-5-direct-selected',
    page.locator('section.card', { has: page.getByRole('radiogroup', { name: 'Dough type' }) }),
  )
  await proof(
    'FR-13-step-6-direct-no-preferment-hydration-68-kept',
    page.locator('section.card', { has: page.getByRole('heading', { name: 'Formula' }) }),
  )

  await chooseType(page, 'Biga')
  await expect(pct).toHaveValue('70')
  await expect(yeast).toHaveValue('0.4')
  await expect(card(page, 'preferment-card').getByText('70% of the flour')).toBeVisible()
  await proof('FR-13-step-7-biga-70-percent-kept', prefInputs)
})

test('FR-14 the current inputs are autosaved and restored after a reload', async ({ page, proof }) => {
  await chooseType(page, 'Biga')
  await setField(page, 'Number of dough balls', '6')
  await setField(page, 'Dough ball weight', '280')
  await setField(page, 'Hydration', '62')
  await setField(page, 'Preferment flour', '80')
  await setField(page, 'Salt', '3')
  await expect(row(page, 'totals-card', 'total')).toHaveText('1680 g')
  const batch = page.locator('section.card', { has: page.getByRole('heading', { name: 'Batch' }) })
  await proof('FR-14-step-1-before-reload-batch', batch)
  await proof('FR-14-step-2-before-reload-biga', page.getByTestId('preferment-inputs'))
  await proof('FR-14-step-3-before-reload-results', card(page, 'totals-card'))

  await page.reload()
  await expect(page.getByRole('radio', { name: 'Biga' })).toBeChecked()
  await expect(field(page, 'Number of dough balls')).toHaveValue('6')
  await expect(field(page, 'Dough ball weight')).toHaveValue('280')
  await expect(field(page, 'Hydration')).toHaveValue('62')
  await expect(field(page, 'Preferment flour')).toHaveValue('80')
  await expect(field(page, 'Salt')).toHaveValue('3')
  await expect(row(page, 'totals-card', 'total')).toHaveText('1680 g')
  await proof('FR-14-step-4-after-reload-batch', batch)
  await proof('FR-14-step-5-after-reload-biga', page.getByTestId('preferment-inputs'))
  await proof('FR-14-step-6-after-reload-results', card(page, 'totals-card'))
})

test('FR-15 saved doughs: save, rename, overwrite, load, delete with confirmation, order and reload', async ({
  page,
  proof,
}) => {
  const panel = page.getByTestId('saved-doughs')
  await expect(page.getByTestId('saved-empty')).toBeVisible()

  // 1. Save the default direct dough; the name field defaults to the summary.
  await page.getByRole('button', { name: 'Save current dough' }).click()
  await expect(page.getByLabel('Name', { exact: true })).toHaveValue('Direct · 65% · 4 × 250 g')
  await proof('FR-15-step-1-save-form-with-default-name', panel)
  await page.getByLabel('Name', { exact: true }).fill('Friday pizza')
  await page.getByRole('button', { name: 'Save', exact: true }).click()
  await expect.poll(() => savedNames(page)).toEqual(['Friday pizza'])

  // 2. Save a second dough: the newest is listed first, with its summary line.
  await chooseType(page, 'Biga')
  await setField(page, 'Hydration', '60')
  await saveDough(page, 'Biga night')
  await expect.poll(() => savedNames(page)).toEqual(['Biga night', 'Friday pizza'])
  await expect(panel.getByText('Biga 50% · 60% · 4 × 250 g')).toBeVisible()
  await proof('FR-15-step-2-two-saved-newest-first', panel)

  // 3. Rename.
  await page.getByRole('button', { name: 'Rename Friday pizza' }).click()
  await page.getByLabel('New name').fill('Neapolitan')
  await proof('FR-15-step-3-rename-in-page', panel)
  await page.getByRole('button', { name: 'Save name' }).click()
  await expect.poll(() => savedNames(page)).toEqual(['Biga night', 'Neapolitan'])

  // 4. Overwrite "Biga night" with the current inputs (hydration now 66%, 3% oil).
  await setField(page, 'Hydration', '66')
  await setField(page, 'Oil', '3')
  await page.getByRole('button', { name: 'Overwrite Biga night' }).click()
  await expect(panel.getByText('Biga 50% · 66% · 4 × 250 g')).toBeVisible()
  await proof('FR-15-step-4-overwritten-with-66-percent', panel)

  // 5. Change the form (Poolish 70%, no oil, "More ingredients" closed), then load
  //    "Biga night": every field comes back exactly as saved, not the defaults.
  await chooseType(page, 'Poolish')
  await setField(page, 'Hydration', '70')
  await setField(page, 'Oil', '0')
  await page.getByText('More ingredients').click()
  await expect(field(page, 'Oil')).toBeHidden()
  await page.getByRole('button', { name: 'Load Biga night' }).click()
  await expect(page.getByRole('radio', { name: 'Biga' })).toBeChecked()
  await expect(field(page, 'Hydration')).toHaveValue('66')
  await expect(field(page, 'Preferment flour')).toHaveValue('50')
  await expect(field(page, 'Preferment yeast (IDY)')).toHaveValue('0.4')
  await expect(field(page, 'Final-mix yeast (IDY)')).toHaveValue('0')
  // The saved oil is shown in its field, not only in the results.
  await expect(field(page, 'Oil')).toBeVisible()
  await expect(field(page, 'Oil')).toHaveValue('3')
  await expect(row(page, 'totals-card', 'oil')).toHaveText('17.4 g')
  await expect(row(page, 'preferment-card', 'flour')).toHaveText('291 g')
  await proof('FR-15-step-5-loaded-biga-night-formula', formulaCard(page))
  await proof('FR-15-step-5-loaded-biga-night-biga-fields', page.getByTestId('preferment-inputs'))

  // 6. Load "Neapolitan": the form shows its values and it moves to the top.
  await page.getByRole('button', { name: 'Load Neapolitan' }).click()
  await expect(page.getByRole('radio', { name: 'Direct' })).toBeChecked()
  await expect(field(page, 'Hydration')).toHaveValue('65')
  await expect.poll(() => savedNames(page)).toEqual(['Neapolitan', 'Biga night'])
  await expect(row(page, 'totals-card', 'flour')).toHaveText('595 g')
  await proof('FR-15-step-6-loaded-neapolitan-moves-to-top', panel)

  // 7. Delete with an in-page confirmation (cancel first, then confirm).
  await page.getByRole('button', { name: 'Delete Biga night' }).click()
  await expect(panel.getByText('Delete “Biga night”? This cannot be undone.')).toBeVisible()
  await proof('FR-15-step-7-delete-confirmation', panel)
  await panel.getByRole('button', { name: 'Cancel' }).click()
  await expect.poll(() => savedNames(page)).toEqual(['Neapolitan', 'Biga night'])
  await page.getByRole('button', { name: 'Delete Biga night' }).click()
  await panel.getByRole('button', { name: 'Delete', exact: true }).click()
  await expect.poll(() => savedNames(page)).toEqual(['Neapolitan'])

  // 8. Saved doughs persist across a reload.
  await page.reload()
  await expect.poll(() => savedNames(page)).toEqual(['Neapolitan'])
  await expect(panel.getByText('Direct · 65% · 4 × 250 g')).toBeVisible()
  await proof('FR-15-step-8-after-reload', panel)
})

test('FR-15 save and overwrite are disabled while the inputs are invalid', async ({ page, proof }) => {
  await saveDough(page, 'Valid dough')
  await setField(page, 'Hydration', '30')
  await expect(page.getByRole('button', { name: 'Save current dough' })).toBeDisabled()
  await expect(page.getByRole('button', { name: 'Overwrite Valid dough' })).toBeDisabled()
  await expect(page.getByText('Fix the highlighted inputs to save.')).toBeVisible()
  await proof('FR-15-save-disabled-while-invalid', page.getByTestId('saved-doughs'))
})

const storedData = (page: Page) =>
  page.evaluate(() => JSON.parse(localStorage.getItem('dough-calculator:v1')!) as StoredData)

interface StoredData {
  current: { hydrationPct: number }
  saved: { name: string }[]
}

test('FR-15 two tabs: a dough saved in one tab is kept when the other tab changes its inputs', async ({
  page,
  context,
  proof,
}) => {
  // Tab A (page) has been open since before tab B saved anything.
  const tabB = await context.newPage()
  await openApp(tabB)
  await setField(tabB, 'Hydration', '70')
  await saveDough(tabB, 'Saved in tab B')
  await proof('FR-15-two-tabs-1-tab-b-saved-a-dough', tabB.getByTestId('saved-doughs'))

  // Tab A lists it after the storage event, and changing an input there keeps it stored.
  await expect.poll(() => savedNames(page)).toEqual(['Saved in tab B'])
  await setField(page, 'Hydration', '62')
  await expect.poll(async () => (await storedData(page)).current.hydrationPct).toBe(62)
  expect((await storedData(page)).saved.map((d) => d.name)).toEqual(['Saved in tab B'])
  await expect(field(page, 'Hydration')).toHaveValue('62')
  await proof('FR-15-two-tabs-2-tab-a-edited-and-still-lists-it', page.getByTestId('saved-doughs'))

  // Tab A saves its own dough: tab B lists both, and so does a tab opened now.
  await saveDough(page, 'Saved in tab A')
  await expect.poll(() => savedNames(tabB)).toEqual(['Saved in tab A', 'Saved in tab B'])
  const tabC = await context.newPage()
  await openApp(tabC)
  await expect.poll(() => savedNames(tabC)).toEqual(['Saved in tab A', 'Saved in tab B'])
  await expect(field(tabC, 'Hydration')).toHaveValue('62')
  await proof('FR-15-two-tabs-3-a-new-tab-lists-both', tabC.getByTestId('saved-doughs'))
})

test('FR-15 two tabs: a tab that missed the storage event still keeps the other tab’s dough when it saves', async ({
  page,
  context,
  proof,
}) => {
  // Tab A never sees storage events (like a frozen or cached tab).
  await page.addInitScript(() => {
    window.addEventListener('storage', (event) => event.stopImmediatePropagation(), { capture: true })
  })
  await page.reload()
  const tabB = await context.newPage()
  await openApp(tabB)
  await saveDough(tabB, 'Saved in tab B')
  await expect.poll(async () => (await storedData(page)).saved.map((d) => d.name)).toEqual(['Saved in tab B'])
  expect(await savedNames(page)).toEqual([])

  // Saving in tab A merges with what is stored instead of writing its own stale list.
  await saveDough(page, 'Saved in tab A')
  expect((await storedData(page)).saved.map((d) => d.name)).toEqual(['Saved in tab B', 'Saved in tab A'])
  await expect.poll(() => savedNames(page)).toEqual(['Saved in tab A', 'Saved in tab B'])
  await proof('FR-15-two-tabs-missed-event-tab-a-keeps-both', page.getByTestId('saved-doughs'))
})

test('FR-15 two tabs: loading a dough another tab deleted (missed storage event) says so and loads nothing', async ({
  page,
  context,
  proof,
}) => {
  // Tab A never sees storage events (like a frozen or cached tab).
  await page.addInitScript(() => {
    window.addEventListener('storage', (event) => event.stopImmediatePropagation(), { capture: true })
  })
  await page.reload()
  await saveDough(page, 'Keep')
  await setField(page, 'Hydration', '70')
  await saveDough(page, 'Deleted in tab B')
  await setField(page, 'Hydration', '62')

  // Tab B deletes it.
  const tabB = await context.newPage()
  await openApp(tabB)
  await tabB.getByRole('button', { name: 'Delete Deleted in tab B' }).click()
  await tabB.getByRole('group', { name: 'Confirm delete' }).getByRole('button', { name: 'Delete' }).click()
  await expect.poll(async () => (await storedData(page)).saved.map((d) => d.name)).toEqual(['Keep'])
  await expect.poll(() => savedNames(tabB)).toEqual(['Keep'])
  await proof('FR-15-removed-in-other-tab-1-tab-b-deleted-it', tabB.getByTestId('saved-doughs'))

  // Tab A missed the event and still lists it.
  const panel = page.getByTestId('saved-doughs')
  expect(await savedNames(page)).toEqual(['Deleted in tab B', 'Keep'])
  await proof('FR-15-removed-in-other-tab-2-tab-a-still-lists-it', panel)

  // Load there: nothing is loaded, the panel says why and the list is refreshed.
  await page.getByRole('button', { name: 'Load Deleted in tab B' }).click()
  await expect(panel.getByRole('status')).toHaveText('That dough was removed in another tab.')
  await expect.poll(() => savedNames(page)).toEqual(['Keep'])
  await expect(field(page, 'Hydration')).toHaveValue('62')
  await expect(page.getByRole('button', { name: 'Load Keep' })).toBeFocused()
  expect((await storedData(page)).saved.map((d) => d.name)).toEqual(['Keep'])
  await proof('FR-15-removed-in-other-tab-3-tab-a-refreshed-nothing-loaded', panel)
  // The screen-reader message is visually hidden; it is shown here for this screenshot only.
  await page.addStyleTag({
    content: `[data-testid="saved-status"] { position: static !important; width: auto !important; height: auto !important;
      margin: 0.75rem 0 0 !important; overflow: visible !important; clip: auto !important; clip-path: none !important;
      white-space: normal !important; font-weight: 600; }`,
  })
  await expect(page.getByTestId('saved-status')).toBeVisible()
  await proof('FR-15-removed-in-other-tab-4-message-shown-for-the-screenshot', panel)
})

test('FR-16 a full storage quota at startup still shows the saved doughs, with saving off', async ({
  page,
  proof,
}) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      const inputs = { doughType: 'biga', hydrationPct: 66, biga: { prefermentPct: 50, prefermentYeastPct: 0.4 } }
      const saved = [{ id: 'kept', name: 'Kept dough', lastUsed: 1, inputs }]
      localStorage.setItem('dough-calculator:v1', JSON.stringify({ version: 1, current: { hydrationPct: 68 }, saved }))
      sessionStorage.setItem('seeded', '1')
    }
    // From here on the quota is full: every localStorage write fails.
    const setItem = Storage.prototype.setItem
    Storage.prototype.setItem = function (key: string, value: string) {
      if (this === window.localStorage) throw new DOMException('The quota has been exceeded.', 'QuotaExceededError')
      setItem.call(this, key, value)
    }
  })
  await page.reload()
  await expect(field(page, 'Hydration')).toHaveValue('68')
  await expect.poll(() => savedNames(page)).toEqual(['Kept dough'])
  await expect(page.getByTestId('storage-notice')).toContainText('Saving is off.')
  await proof('FR-16-full-quota-saved-doughs-shown-read-only', page.getByTestId('saved-doughs'))

  // Loading still works for this visit, and the stored data is left as it was.
  await page.getByRole('button', { name: 'Load Kept dough' }).click()
  await expect(page.getByRole('radio', { name: 'Biga' })).toBeChecked()
  await expect(field(page, 'Hydration')).toHaveValue('66')
  expect((await storedData(page)).current.hydrationPct).toBe(68)
})

test('FR-16 corrupt saved data does not break the app', async ({ page, proof }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      localStorage.setItem('dough-calculator:v1', '{"version":1,"current":{"hydrationPct":"wet","balls":[')
      sessionStorage.setItem('seeded', '1')
    }
  })
  await page.reload()
  await expect(field(page, 'Hydration')).toHaveValue('65')
  await expect(row(page, 'totals-card', 'flour')).toHaveText('595 g')
  await proof('FR-16-corrupt-data-falls-back-to-defaults', card(page, 'totals-card'))
  await setField(page, 'Hydration', '70')
  await expect(row(page, 'totals-card', 'water')).toHaveText('404 g')
  await expect(page.getByTestId('storage-notice')).toHaveCount(0)
  // The corrupt value was replaced with valid data.
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem('dough-calculator:v1')!))
  expect(stored.current.hydrationPct).toBe(70)
  await proof('FR-16-app-keeps-working-at-70-percent', card(page, 'totals-card'))
})

test('FR-16 a saved list with one bad entry keeps the good ones', async ({ page, proof }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('seeded')) {
      const good = { id: 'a', name: 'Good dough', lastUsed: 2, inputs: { doughType: 'poolish', hydrationPct: 70 } }
      const bad = { id: 'b', name: 'Bad dough', lastUsed: 'never' }
      localStorage.setItem('dough-calculator:v1', JSON.stringify({ version: 1, current: {}, saved: [bad, good] }))
      sessionStorage.setItem('seeded', '1')
    }
  })
  await page.reload()
  await expect.poll(() => savedNames(page)).toEqual(['Good dough'])
  await expect(page.getByTestId('saved-doughs').getByText('Poolish 30% · 70% · 4 × 250 g')).toBeVisible()
  await proof('FR-16-bad-entry-dropped-good-kept', page.getByTestId('saved-doughs'))
})

test('FR-16 unavailable storage shows "saving is off" and the app still works', async ({ page, proof }) => {
  await page.addInitScript(() => {
    const fail = () => {
      throw new DOMException('Storage is disabled', 'SecurityError')
    }
    Storage.prototype.getItem = fail
    Storage.prototype.setItem = fail
    Storage.prototype.removeItem = fail
  })
  await page.reload()
  const notice = page.getByTestId('storage-notice')
  await expect(notice).toBeVisible()
  await expect(notice).toContainText('Saving is off.')
  await setField(page, 'Hydration', '70')
  await expect(row(page, 'totals-card', 'water')).toHaveText('404 g')
  // Saved doughs still work for this visit.
  await saveDough(page, 'This visit only')
  await proof('FR-16-saving-is-off-notice', page.getByTestId('saved-doughs'))
  await proof('FR-16-results-still-work', card(page, 'totals-card'))
})

test('FR-17 reset to defaults asks first, restores the defaults and keeps saved doughs', async ({ page, proof }) => {
  await chooseType(page, 'Biga')
  await setField(page, 'Hydration', '72')
  await setField(page, 'Number of dough balls', '9')
  await saveDough(page, 'Keep me')
  const formula = page.locator('section.card', { has: page.getByRole('heading', { name: 'Formula' }) })
  await expect(row(page, 'totals-card', 'total')).toHaveText('2250 g')
  await proof('FR-17-step-1-changed-inputs', formula)
  await proof('FR-17-step-2-results-before-reset', card(page, 'totals-card'))

  await page.getByRole('button', { name: 'Reset to defaults' }).click()
  const reset = page.getByTestId('reset')
  await expect(reset.getByText('Reset all inputs to the defaults? Your saved doughs are kept.')).toBeVisible()
  await proof('FR-17-step-3-in-page-confirmation', reset)

  // Cancel keeps everything.
  await reset.getByRole('button', { name: 'Cancel' }).click()
  await expect(field(page, 'Hydration')).toHaveValue('72')

  await page.getByRole('button', { name: 'Reset to defaults' }).click()
  await reset.getByRole('button', { name: 'Reset inputs' }).click()
  await expect(page.getByRole('radio', { name: 'Direct' })).toBeChecked()
  await expect(field(page, 'Hydration')).toHaveValue('65')
  await expect(field(page, 'Number of dough balls')).toHaveValue('4')
  await expect(row(page, 'totals-card', 'flour')).toHaveText('595 g')
  await expect.poll(() => savedNames(page)).toEqual(['Keep me'])
  await proof('FR-17-step-4-defaults-restored', card(page, 'totals-card'))
  await proof('FR-17-step-5-default-formula', formula)
  await proof('FR-17-step-6-saved-dough-kept', page.getByTestId('saved-doughs'))

  // The saved dough still has its own values.
  await page.getByRole('button', { name: 'Load Keep me' }).click()
  await expect(field(page, 'Hydration')).toHaveValue('72')
})
