import { expect, test } from './fixtures.ts'
import { card, chooseType, field, formulaCard, openApp, openMoreIngredients, setField } from './helpers.ts'

test('FR-20 light and dark themes follow the system setting', async ({ page, proof }) => {
  await page.emulateMedia({ colorScheme: 'light' })
  await openApp(page)
  await chooseType(page, 'Poolish')
  const colours = () =>
    page.evaluate(() => {
      const root = getComputedStyle(document.documentElement)
      return { bg: root.backgroundColor, text: root.color, card: getComputedStyle(document.querySelector('.card')!).backgroundColor }
    })
  const light = await colours()
  expect(light).toEqual({ bg: 'rgb(247, 242, 236)', text: 'rgb(31, 26, 23)', card: 'rgb(255, 255, 255)' })
  await page.evaluate(() => window.scrollTo(0, 0))
  await proof('FR-20-light-top', page)
  await proof('FR-20-light-preferment-card', card(page, 'preferment-card'))

  await page.emulateMedia({ colorScheme: 'dark' })
  const dark = await colours()
  expect(dark).toEqual({ bg: 'rgb(20, 17, 16)', text: 'rgb(244, 238, 233)', card: 'rgb(31, 26, 24)' })
  await page.evaluate(() => window.scrollTo(0, 0))
  await proof('FR-20-dark-top', page)
  await proof('FR-20-dark-preferment-card', card(page, 'preferment-card'))
})

test('FR-21 keyboard: tab to the dough-type control and change it with the arrow keys', async ({ page, proof }) => {
  await openApp(page)
  await expect(page.getByRole('radiogroup', { name: 'Dough type' })).toBeVisible()
  const direct = page.getByRole('radio', { name: 'Direct' })
  const poolish = page.getByRole('radio', { name: 'Poolish' })
  const biga = page.getByRole('radio', { name: 'Biga' })

  await page.keyboard.press('Tab')
  await expect(direct).toBeFocused()
  await page.keyboard.press('ArrowRight')
  await expect(poolish).toBeChecked()
  await expect(poolish).toBeFocused()
  await expect(page.getByTestId('preferment-inputs')).toBeVisible()
  await proof('FR-21-keyboard-arrow-to-poolish', page.locator('fieldset.segmented'), { padding: 12 })

  await page.keyboard.press('ArrowRight')
  await expect(biga).toBeChecked()
  await expect(page.getByTestId('preferment-hydration')).toHaveText('55%')
  await page.keyboard.press('ArrowLeft')
  await page.keyboard.press('ArrowLeft')
  await expect(direct).toBeChecked()
  await expect(page.getByTestId('preferment-inputs')).toHaveCount(0)

  // Tab moves on to the next control.
  await page.keyboard.press('Tab')
  await expect(page.getByRole('button', { name: 'Decrease Number of dough balls' })).toBeFocused()
})

test('FR-21 every input has a visible label and errors are linked with aria-describedby', async ({ page, proof }) => {
  await openApp(page)
  await chooseType(page, 'Poolish')
  await openMoreIngredients(page)
  await page.getByRole('button', { name: 'Save current dough' }).click()

  const labels = await page.evaluate(() =>
    [...document.querySelectorAll('input')].map((input) => {
      const visible = [...(input.labels ?? [])].find((l) => {
        const r = l.getBoundingClientRect()
        return r.width > 1 && r.height > 1 && (l.textContent ?? '').trim() !== ''
      })
      return { input: input.id || input.value, label: visible ? (visible.textContent ?? '').trim() : null }
    }),
  )
  expect(labels.length).toBeGreaterThan(14)
  expect(labels.filter((l) => l.label === null)).toEqual([])

  await expect(field(page, 'Salt')).toHaveAccessibleName('Salt')
  await expect(field(page, 'Salt')).toHaveAccessibleDescription(/percent/)
  await expect(page.getByRole('button', { name: 'Increase Salt' })).toBeVisible()

  await setField(page, 'Salt', 'abc')
  const salt = field(page, 'Salt')
  await expect(salt).toHaveAttribute('aria-invalid', 'true')
  const describedBy = (await salt.getAttribute('aria-describedby'))!.split(' ')
  expect(describedBy[0]).toBe('saltPct-error')
  await expect(page.locator('#saltPct-error')).toHaveText('Enter a number.')
  await expect(salt).toHaveAccessibleDescription(/^Enter a number\./)
  await proof('FR-21-error-linked-with-aria-describedby', formulaCard(page))

  await setField(page, 'Preferment flour', '0')
  await expect(field(page, 'Preferment flour')).toHaveAccessibleDescription(/Enter a value from 1 to 100\./)
})

test('FR-15 FR-21 keyboard: saved-dough actions never drop the focus to the page', async ({ page, proof }) => {
  await openApp(page)
  const panel = page.getByTestId('saved-doughs')
  const button = (name: string) => panel.getByRole('button', { name, exact: true })
  const saveWithKeyboard = async (name: string) => {
    await button('Save current dough').focus()
    await page.keyboard.press('Enter')
    await expect(page.getByLabel('Name', { exact: true })).toBeFocused()
    await page.keyboard.press('ControlOrMeta+a')
    await page.keyboard.type(name)
    await page.keyboard.press('Enter')
    await expect(panel.locator('.name', { hasText: name })).toBeVisible()
  }

  // Save with Enter: focus returns to "Save current dough".
  await saveWithKeyboard('Keyboard dough')
  await expect(button('Save current dough')).toBeFocused()
  await saveWithKeyboard('Second dough')
  await expect(button('Save current dough')).toBeFocused()

  // Load moves the dough to the top; the Load button keeps the focus.
  await button('Load Keyboard dough').focus()
  await page.keyboard.press('Enter')
  await expect(panel.locator('[data-testid="saved-entry"] .name').first()).toHaveText('Keyboard dough')
  await expect(button('Load Keyboard dough')).toBeFocused()

  // Rename with Enter: focus returns to that dough's Rename button.
  await button('Rename Second dough').focus()
  await page.keyboard.press('Enter')
  await expect(page.getByLabel('New name')).toBeFocused()
  await page.keyboard.press('ControlOrMeta+a')
  await page.keyboard.type('Renamed dough')
  await page.keyboard.press('Enter')
  await expect(button('Rename Renamed dough')).toBeFocused()

  // Delete: the confirmation gets the focus, and after deleting the next dough's Load button.
  await button('Delete Keyboard dough').focus()
  await page.keyboard.press('Enter')
  await expect(button('Delete')).toBeFocused()
  await proof('FR-15-FR-21-keyboard-delete-confirmation-focused', panel)
  await page.keyboard.press('Enter')
  await expect(panel.locator('[data-testid="saved-entry"] .name')).toHaveText(['Renamed dough'])
  await expect(button('Load Renamed dough')).toBeFocused()
  await proof('FR-15-FR-21-keyboard-focus-on-next-dough-after-delete', panel)
})
