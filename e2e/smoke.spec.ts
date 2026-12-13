import { expect, test } from './fixtures.ts'

test('smoke: the app shell loads at /dough-calculator/', async ({ page, proof }) => {
  const response = await page.goto('./')
  expect(response?.status()).toBe(200)
  expect(new URL(page.url()).pathname).toBe('/dough-calculator/')
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dough Calculator')
  await proof('smoke-app-shell')
})
