import { expect, test } from './fixtures.ts'
import { card, chooseType, field, formulaCard, openApp, row, setField } from './helpers.ts'

test.beforeEach(async ({ page }) => {
  await openApp(page)
})

test.describe('worked examples', () => {
  test('FR-01 FR-11 worked example 1: direct dough totals', async ({ page, proof }) => {
    await expect(page.getByRole('radio', { name: 'Direct' })).toBeChecked()
    await setField(page, 'Number of dough balls', '4')
    await setField(page, 'Dough ball weight', '250')
    await setField(page, 'Hydration', '65')
    await setField(page, 'Salt', '2.8')
    await setField(page, 'Yeast (IDY)', '0.3')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('595 g')
    await expect(row(page, 'totals-card', 'water')).toHaveText('387 g')
    await expect(row(page, 'totals-card', 'salt')).toHaveText('16.7 g')
    await expect(row(page, 'totals-card', 'yeast')).toHaveText('1.78 g')
    await expect(row(page, 'totals-card', 'total')).toHaveText('1000 g')
    await expect(card(page, 'preferment-card')).toHaveCount(0)
    await expect(card(page, 'final-mix-card')).toHaveCount(0)
    await proof('FR-01-FR-11-example-1-direct-totals', card(page, 'totals-card'))
  })

  test('FR-01 FR-08 FR-11 worked example 2: poolish 30% preferment and final mix', async ({ page, proof }) => {
    await chooseType(page, 'Poolish')
    await expect(page.getByRole('radio', { name: 'Poolish' })).toBeChecked()
    await setField(page, 'Preferment flour', '30')
    await setField(page, 'Preferment yeast (IDY)', '0.1')
    await setField(page, 'Final-mix yeast (IDY)', '0.05')
    await expect(page.getByTestId('preferment-hydration')).toHaveText('100%')
    await expect(card(page, 'preferment-card').getByRole('heading')).toHaveText('Poolish')
    await expect(row(page, 'preferment-card', 'flour')).toHaveText('179 g')
    await expect(row(page, 'preferment-card', 'water')).toHaveText('179 g')
    await expect(row(page, 'preferment-card', 'yeast')).toHaveText('0.18 g')
    await expect(row(page, 'final-mix-card', 'flour')).toHaveText('417 g')
    await expect(row(page, 'final-mix-card', 'water')).toHaveText('208 g')
    await expect(row(page, 'final-mix-card', 'salt')).toHaveText('16.7 g')
    await expect(row(page, 'final-mix-card', 'yeast')).toHaveText('0.30 g')
    // Preferment + final mix equals the totals.
    await expect(row(page, 'final-mix-card', 'preferment')).toHaveText('358 g')
    await expect(row(page, 'final-mix-card', 'total')).toHaveText('1000 g')
    await expect(row(page, 'totals-card', 'total')).toHaveText('1000 g')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('596 g')
    await proof('FR-08-poolish-inputs', page.getByTestId('preferment-inputs'))
    await proof('FR-08-FR-11-example-2-poolish-preferment', card(page, 'preferment-card'))
    await proof('FR-08-FR-11-example-2-poolish-final-mix', card(page, 'final-mix-card'))
    await proof('FR-01-FR-11-example-2-poolish-results', page.locator('#results'))
  })

  test('FR-01 FR-09 FR-11 worked example 3: 100% biga with 20% whole wheat', async ({ page, proof }) => {
    await chooseType(page, 'Biga')
    await setField(page, 'Preferment flour', '100')
    await setField(page, 'Preferment yeast (IDY)', '0.4')
    await setField(page, 'Final-mix yeast (IDY)', '0')
    await setField(page, 'Whole wheat', '20')
    await expect(page.getByTestId('preferment-hydration')).toHaveText('55%')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('595 g')
    await expect(row(page, 'totals-card', 'white-flour')).toHaveText('476 g')
    await expect(row(page, 'totals-card', 'whole-wheat')).toHaveText('119 g')
    await expect(row(page, 'preferment-card', 'flour')).toHaveText('595 g')
    await expect(row(page, 'preferment-card', 'white-flour')).toHaveText('476 g')
    await expect(row(page, 'preferment-card', 'whole-wheat')).toHaveText('119 g')
    await expect(row(page, 'preferment-card', 'water')).toHaveText('327 g')
    await expect(row(page, 'preferment-card', 'yeast')).toHaveText('2.38 g')
    // Final flour and final yeast are 0, so their rows are hidden.
    await expect(row(page, 'final-mix-card', 'flour')).toHaveCount(0)
    await expect(row(page, 'final-mix-card', 'yeast')).toHaveCount(0)
    await expect(row(page, 'final-mix-card', 'water')).toHaveText('59.5 g')
    await expect(row(page, 'final-mix-card', 'salt')).toHaveText('16.6 g')
    await expect(row(page, 'final-mix-card', 'total')).toHaveText('1000 g')
    await proof('FR-09-biga-inputs', page.getByTestId('preferment-inputs'))
    await proof('FR-09-FR-11-example-3-biga-results', page.locator('#results'))
  })
})

test.describe('inputs change the results', () => {
  test('FR-02 balls and ball weight scale every quantity', async ({ page, proof }) => {
    await expect(row(page, 'totals-card', 'total')).toHaveText('1000 g')
    await setField(page, 'Number of dough balls', '8')
    await setField(page, 'Dough ball weight', '300')
    await expect(row(page, 'totals-card', 'total')).toHaveText('2400 g')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('1428 g')
    await expect(row(page, 'totals-card', 'water')).toHaveText('928 g')
    await expect(row(page, 'totals-card', 'salt')).toHaveText('40.0 g')
    await expect(row(page, 'totals-card', 'yeast')).toHaveText('4.28 g')
    await expect(page.getByTestId('ball-target')).toHaveText('8 × 300 g dough balls')
    await proof('FR-02-batch-inputs', page.locator('section.card', { has: page.getByRole('heading', { name: 'Batch' }) }))
    await proof('FR-02-8-x-300-g-totals', card(page, 'totals-card'))
  })

  test('FR-03 bowl residue adds extra dough', async ({ page, proof }) => {
    await setField(page, 'Bowl residue', '5')
    await expect(row(page, 'totals-card', 'total')).toHaveText('1050 g')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('625 g')
    await expect(row(page, 'totals-card', 'water')).toHaveText('406 g')
    await expect(page.getByTestId('ball-target')).toHaveText('4 × 250 g dough balls + 5% residue')
    await proof('FR-03-residue-5-percent-totals', card(page, 'totals-card'))
  })

  test('FR-04 hydration sets total water, counting the preferment water', async ({ page, proof }) => {
    await setField(page, 'Hydration', '70')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('578 g')
    await expect(row(page, 'totals-card', 'water')).toHaveText('404 g')
    await proof('FR-04-hydration-70-direct', card(page, 'totals-card'))
    await chooseType(page, 'Poolish')
    await setField(page, 'Final-mix yeast (IDY)', '0')
    // Total water 405 g = poolish water 174 g + final-mix water 231 g.
    await expect(row(page, 'totals-card', 'water')).toHaveText('405 g')
    await expect(row(page, 'preferment-card', 'water')).toHaveText('174 g')
    await expect(row(page, 'final-mix-card', 'water')).toHaveText('231 g')
    await proof('FR-04-hydration-70-poolish', page.locator('#results'))
  })

  test('FR-05 whole wheat splits the flour into white and whole wheat', async ({ page, proof }) => {
    await expect(row(page, 'totals-card', 'white-flour')).toHaveCount(0)
    await expect(row(page, 'totals-card', 'whole-wheat')).toHaveCount(0)
    await setField(page, 'Whole wheat', '20')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('595 g')
    await expect(row(page, 'totals-card', 'white-flour')).toHaveText('476 g')
    await expect(row(page, 'totals-card', 'whole-wheat')).toHaveText('119 g')
    await proof('FR-05-whole-wheat-20-percent', card(page, 'totals-card'))
  })

  test('FR-06 salt and yeast percentages are adjustable', async ({ page, proof }) => {
    await setField(page, 'Salt', '3')
    await setField(page, 'Yeast (IDY)', '0.5')
    await expect(row(page, 'totals-card', 'salt')).toHaveText('17.8 g')
    await expect(row(page, 'totals-card', 'yeast')).toHaveText('2.97 g')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('593 g')
    await proof('FR-06-salt-3-yeast-0.5', card(page, 'totals-card'))
  })

  test('FR-07 oil, sugar/honey and malt rows appear only when not 0', async ({ page, proof }) => {
    for (const key of ['oil', 'sugar', 'malt']) await expect(row(page, 'totals-card', key)).toHaveCount(0)
    await setField(page, 'Oil', '3')
    await setField(page, 'Sugar / honey', '2')
    await setField(page, 'Diastatic malt', '0.5')
    await expect(row(page, 'totals-card', 'oil')).toHaveText('17.3 g')
    await expect(row(page, 'totals-card', 'sugar')).toHaveText('11.5 g')
    await expect(row(page, 'totals-card', 'malt')).toHaveText('2.88 g')
    await expect(row(page, 'totals-card', 'flour')).toHaveText('576 g')
    await proof('FR-07-extras-inputs', page.locator('section.card', { has: page.getByRole('heading', { name: 'Formula' }) }))
    await proof('FR-07-extras-in-totals', card(page, 'totals-card'))
    await setField(page, 'Sugar / honey', '0')
    await expect(row(page, 'totals-card', 'sugar')).toHaveCount(0)
    await expect(row(page, 'totals-card', 'oil')).toHaveText('17.5 g')
    await chooseType(page, 'Poolish')
    await expect(row(page, 'final-mix-card', 'oil')).toHaveText(/g$/)
    await expect(row(page, 'final-mix-card', 'sugar')).toHaveCount(0)
    await proof('FR-07-extras-in-final-mix', card(page, 'final-mix-card'))
  })
})

test.describe('preferment flour and errors', () => {
  test('FR-10 example 3 shows the whole-wheat shortfall note', async ({ page, proof }) => {
    await chooseType(page, 'Biga')
    await setField(page, 'Preferment flour', '100')
    await setField(page, 'Final-mix yeast (IDY)', '0')
    await setField(page, 'Whole wheat', '20')
    const note = page.getByTestId('note-prefermentUsesWholeWheat')
    await expect(note).toHaveText('There is not enough white flour for the biga, so it also uses whole wheat flour.')
    await expect(row(page, 'preferment-card', 'whole-wheat')).toHaveText('119 g')
    await proof('FR-10-biga-shortfall-note', card(page, 'preferment-card'))
    // With 50% biga there is enough white flour: no note, no whole wheat in the biga.
    await setField(page, 'Preferment flour', '50')
    await expect(note).toHaveCount(0)
    await expect(row(page, 'preferment-card', 'whole-wheat')).toHaveCount(0)
    await expect(row(page, 'final-mix-card', 'whole-wheat')).toHaveText('119 g')
    await proof('FR-10-biga-50-uses-white-flour-only', page.locator('#results'))
  })

  test('FR-05 FR-10 flour sub-rows that would be 0.00 g are hidden, and 100% whole wheat gets its own note', async ({
    page,
    proof,
  }) => {
    // Biga 90% with 20% whole wheat: the biga takes all the white flour.
    await chooseType(page, 'Biga')
    await setField(page, 'Preferment flour', '90')
    await setField(page, 'Whole wheat', '20')
    await expect(row(page, 'final-mix-card', 'flour')).toHaveText('59.5 g')
    await expect(row(page, 'final-mix-card', 'whole-wheat')).toHaveText('59.5 g')
    await expect(row(page, 'final-mix-card', 'white-flour')).toHaveCount(0)
    await expect(card(page, 'final-mix-card')).not.toContainText('0.00')
    await proof('FR-10-biga-90-final-mix-has-no-white-flour-row', card(page, 'final-mix-card'))

    // 100% whole wheat: no white flour row anywhere, and the note says there is none.
    await setField(page, 'Whole wheat', '100')
    const note = page.getByTestId('note-prefermentUsesWholeWheat')
    await expect(note).toHaveText('There is no white flour in this dough, so the biga uses whole wheat flour only.')
    for (const id of ['totals-card', 'preferment-card', 'final-mix-card'] as const) {
      await expect(row(page, id, 'white-flour')).toHaveCount(0)
      await expect(card(page, id)).not.toContainText('0.00')
    }
    await expect(row(page, 'totals-card', 'whole-wheat')).toHaveText('595 g')
    await proof('FR-05-FR-10-100-percent-whole-wheat-no-white-flour-rows', page.locator('#results'))
  })

  test('FR-12 an out-of-range value shows an inline error and the results show —', async ({ page, proof }) => {
    await setField(page, 'Hydration', '120')
    const input = field(page, 'Hydration')
    const error = page.locator('#hydrationPct-error')
    await expect(error).toHaveText('Enter a value from 50 to 100.')
    await expect(input).toHaveAttribute('aria-invalid', 'true')
    await expect(input).toHaveAttribute('aria-describedby', /hydrationPct-error/)
    for (const key of ['flour', 'water', 'salt', 'yeast', 'total']) {
      await expect(row(page, 'totals-card', key)).toHaveText('—')
    }
    await expect(page.getByTestId('summary-bar')).not.toContainText(/\d/)
    await proof('FR-12-out-of-range-hydration', formulaCard(page))
    await proof('FR-12-results-dash', page.locator('#results'))
  })

  test('FR-12 poolish 100% at 65% hydration shows the largest preferment % that works', async ({ page, proof }) => {
    await chooseType(page, 'Poolish')
    await setField(page, 'Preferment flour', '100')
    await expect(page.locator('#prefermentPct-error')).toHaveText(
      'The poolish holds more water than the whole dough at 65% hydration. Use at most 65%.',
    )
    await expect(row(page, 'final-mix-card', 'total')).toHaveText('—')
    await proof('FR-12-poolish-max-percent-error', page.getByTestId('preferment-inputs'))
    await setField(page, 'Preferment flour', '65')
    await expect(page.locator('#prefermentPct-error')).toHaveCount(0)
    await expect(row(page, 'final-mix-card', 'total')).toHaveText('1000 g')
    // Final-mix water is exactly 0, so the row is hidden.
    await expect(row(page, 'final-mix-card', 'water')).toHaveCount(0)
  })

  test('FR-09 FR-12 biga 100% at 50% hydration suggests at most 90.9%', async ({ page, proof }) => {
    await chooseType(page, 'Biga')
    await setField(page, 'Preferment flour', '100')
    await setField(page, 'Hydration', '50')
    await expect(page.locator('#prefermentPct-error')).toContainText('Use at most 90.9%.')
    await setField(page, 'Preferment flour', '90.9')
    await expect(page.locator('#prefermentPct-error')).toHaveCount(0)
    await expect(row(page, 'totals-card', 'total')).toHaveText('1000 g')
    await setField(page, 'Hydration', '60')
    await setField(page, 'Preferment flour', '100')
    await expect(row(page, 'final-mix-card', 'total')).toHaveText('1000 g')
    await proof('FR-09-biga-100-at-60-percent', page.locator('#results'))
  })
})
