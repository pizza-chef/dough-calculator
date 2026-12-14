import { expect, test } from './fixtures.ts'
import { field, openApp, press, row, setField } from './helpers.ts'

test('FR-19 a decimal comma is accepted and the − / + steppers clamp to the range and round to the step', async ({
  page,
  proof,
}, testInfo) => {
  await openApp(page)
  const salt = field(page, 'Salt')
  const saltField = page.locator('.field', { has: salt })
  const saltTotal = row(page, 'totals-card', 'salt')
  // Viewport shots with the field centred: the sticky bar at the bottom shows the salt / yeast total.
  const shot = async (name: string, target: typeof salt) => {
    await target.evaluate((el) => el.scrollIntoView({ block: 'center' }))
    await proof(name, page)
  }

  // 1. Start from 2.5% salt.
  await setField(page, 'Salt', '2.5')
  await expect(saltTotal).toHaveText('14.9 g')
  await shot('FR-19-step-1-salt-2.5-percent', saltField)

  // 2. Type "2,8" with a decimal comma: the raw text stays while typing and 2.8 is used.
  await salt.click()
  await salt.fill('')
  await salt.pressSequentially('2,')
  await expect(salt).toHaveValue('2,')
  await salt.pressSequentially('8')
  await expect(salt).toHaveValue('2,8')
  await expect(saltTotal).toHaveText('16.7 g')
  await expect(page.getByTestId('summary-bar').locator('[data-item="salt"] dd')).toHaveText('16.7 g')
  await shot('FR-19-step-2-typed-2,8-uses-2.8', saltField)

  // 3. Leaving the field reformats it.
  await salt.blur()
  await expect(salt).toHaveValue('2.8')
  await shot('FR-19-step-3-reformatted-on-blur', saltField)

  // 4. Tap + past the maximum (5%): it clamps at 5 and shows no error.
  await setField(page, 'Salt', '4.8')
  const plus = page.getByRole('button', { name: 'Increase Salt' })
  for (let i = 0; i < 5; i++) await press(plus, testInfo)
  await expect(salt).toHaveValue('5')
  await expect(page.locator('#saltPct-error')).toHaveCount(0)
  await expect(saltTotal).toHaveText('29.4 g')
  await shot('FR-19-step-4-plus-clamps-at-5-percent', saltField)

  // 5. Yeast steps by 0.05 without floating-point noise and clamps at 0.
  const yeast = field(page, 'Yeast (IDY)')
  const yeastField = page.locator('.field', { has: yeast })
  await setField(page, 'Yeast (IDY)', '0.25')
  await press(page.getByRole('button', { name: 'Increase Yeast (IDY)' }), testInfo)
  await expect(yeast).toHaveValue('0.3')
  const minus = page.getByRole('button', { name: 'Decrease Yeast (IDY)' })
  for (let i = 0; i < 8; i++) await press(minus, testInfo)
  await expect(yeast).toHaveValue('0')
  await expect(page.locator('#yeastPct-error')).toHaveCount(0)
  await shot('FR-19-step-5-yeast-minus-clamps-at-0', yeastField)

  // 6. + from 0 steps to exactly 0.05.
  await press(page.getByRole('button', { name: 'Increase Yeast (IDY)' }), testInfo)
  await expect(yeast).toHaveValue('0.05')
  await shot('FR-19-step-6-yeast-plus-steps-to-0.05', yeastField)
})

test('FR-19 number fields are text fields with a numeric keyboard (not type=number)', async ({ page }) => {
  await openApp(page)
  const inputs = page.locator('.field input')
  const count = await inputs.count()
  expect(count).toBeGreaterThan(8)
  for (let i = 0; i < count; i++) {
    const input = inputs.nth(i)
    await expect(input).toHaveAttribute('type', 'text')
    const id = await input.getAttribute('id')
    await expect(input).toHaveAttribute('inputmode', id === 'balls' ? 'numeric' : 'decimal')
  }
  // Stepper buttons don't zoom on fast taps.
  const touchAction = await page
    .getByRole('button', { name: 'Increase Salt' })
    .evaluate((el) => getComputedStyle(el).touchAction)
  expect(touchAction).toBe('manipulation')
})

test.describe('with a Dutch browser', () => {
  test.use({ locale: 'nl-NL' })

  test('FR-11 FR-19 numbers use the browser decimal separator', async ({ page, proof }) => {
    await openApp(page)
    expect(await page.evaluate(() => navigator.language)).toBe('nl-NL')
    await expect(field(page, 'Salt')).toHaveValue('2,8')
    await expect(row(page, 'totals-card', 'salt')).toHaveText('16,7 g')
    await expect(row(page, 'totals-card', 'yeast')).toHaveText('1,78 g')
    await setField(page, 'Salt', '3.1')
    await expect(field(page, 'Salt')).toHaveValue('3,1')
    await proof('FR-11-FR-19-dutch-decimal-comma', page.getByTestId('totals-card'))
  })
})

test.describe('with an Arabic (Egypt) browser', () => {
  test.use({ locale: 'ar-EG' })

  test('FR-11 FR-19 numbers use Latin digits, Backspace leaves a valid number and Arabic digits are understood', async ({
    page,
    proof,
  }) => {
    await openApp(page)
    expect(await page.evaluate(() => navigator.language)).toBe('ar-EG')
    const salt = field(page, 'Salt')
    const saltTotal = row(page, 'totals-card', 'salt')
    await expect(salt).toHaveValue('2.8')
    await expect(saltTotal).toHaveText('16.7 g')
    await expect(row(page, 'totals-card', 'yeast')).toHaveText('1.78 g')

    // Backspace on "2.8" leaves "2.", which is still 2% salt (no "Enter a number." error).
    await salt.click()
    await salt.press('End')
    await salt.press('Backspace')
    await expect(salt).toHaveValue('2.')
    await expect(page.locator('#saltPct-error')).toHaveCount(0)
    await expect(saltTotal).toHaveText('12.0 g')

    // Digits from an Arabic keyboard with the Arabic decimal separator: ٣٫١ is 3.1.
    await salt.fill('٣٫١')
    await expect(saltTotal).toHaveText('18.4 g')
    await salt.blur()
    await expect(salt).toHaveValue('3.1')
    await expect(page.locator('#saltPct-error')).toHaveCount(0)
    await proof('FR-11-FR-19-arabic-egypt-latin-digits', page.getByTestId('totals-card'))
  })
})
