import type { APIResponse } from '@playwright/test'
import { expect, test } from './fixtures.ts'
import { openApp } from './helpers.ts'

const BASE = '/dough-calculator/'

/** Width and height from a PNG's IHDR chunk. */
function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(1, 4).toString('latin1'), 'PNG signature').toBe('PNG')
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

async function expectPng(response: APIResponse, size: number) {
  expect(response.status(), response.url()).toBe(200)
  expect(response.headers()['content-type'], response.url()).toMatch(/^image\/png/)
  expect(pngSize(await response.body())).toEqual({ width: size, height: size })
}

test('FR-22 the web app manifest is served under /dough-calculator/ with every icon it lists', async ({
  page,
  baseURL,
}) => {
  const manifestUrl = new URL('manifest.webmanifest', baseURL)
  expect(manifestUrl.pathname).toBe(`${BASE}manifest.webmanifest`)
  const response = await page.request.get(manifestUrl.href)
  expect(response.status()).toBe(200)
  expect(response.headers()['content-type']).toMatch(/^application\/(manifest\+)?json/)

  const manifest = await response.json()
  expect(manifest).toMatchObject({
    name: 'Dough Calculator',
    short_name: 'Dough',
    start_url: BASE,
    scope: BASE,
    display: 'standalone',
    background_color: expect.stringMatching(/^#[0-9a-f]{6}$/i),
    theme_color: expect.stringMatching(/^#[0-9a-f]{6}$/i),
  })

  const icons: { src: string; sizes: string; type: string }[] = manifest.icons
  expect(icons.map((icon) => icon.sizes).sort()).toEqual(['192x192', '512x512'])
  for (const icon of icons) {
    expect(icon.type).toBe('image/png')
    // Paths are resolved against the manifest URL, so they must stay under the base path.
    const iconUrl = new URL(icon.src, manifestUrl)
    expect(iconUrl.pathname.startsWith(BASE), iconUrl.pathname).toBe(true)
    await expectPng(await page.request.get(iconUrl.href), Number(icon.sizes.split('x')[0]))
  }
})

test('FR-22 index.html links the manifest, icons and theme colours under /dough-calculator/', async ({
  page,
}) => {
  await openApp(page)

  const head = page.locator('head')
  await expect(head.locator('link[rel="manifest"]')).toHaveAttribute('href', `${BASE}manifest.webmanifest`)
  await expect(head.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
    'href',
    `${BASE}icons/apple-touch-icon.png`,
  )
  await expect(head.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveAttribute('href', `${BASE}icon.svg`)
  await expect(head.locator('link[rel="icon"][type="image/png"]')).toHaveAttribute(
    'href',
    `${BASE}icons/icon-192.png`,
  )
  await expect(head.locator('meta[name="theme-color"][media="(prefers-color-scheme: light)"]')).toHaveAttribute(
    'content',
    '#f7f2ec',
  )
  await expect(head.locator('meta[name="theme-color"][media="(prefers-color-scheme: dark)"]')).toHaveAttribute(
    'content',
    '#141110',
  )

  // Every linked file really loads from the preview server.
  const hrefs = await head
    .locator('link[rel="manifest"], link[rel="icon"], link[rel="apple-touch-icon"]')
    .evaluateAll((links) => links.map((link) => (link as HTMLLinkElement).href))
  expect(hrefs).toHaveLength(4)
  for (const href of hrefs) {
    const response = await page.request.get(href)
    expect(response.status(), href).toBe(200)
  }
  await expectPng(await page.request.get(`${BASE}icons/apple-touch-icon.png`), 180)
  const svg = await page.request.get(`${BASE}icon.svg`)
  expect(svg.headers()['content-type']).toMatch(/^image\/svg\+xml/)
})

test('FR-22 app icon at 512 px and as the 180 px apple-touch-icon', async ({ page, proof }) => {
  await openApp(page)
  const dpr = await page.evaluate(() => window.devicePixelRatio)

  // Show each icon at one image pixel per device pixel, so the screenshot is the real PNG.
  for (const { file, size, name } of [
    { file: 'icon-512.png', size: 512, name: 'FR-22-app-icon-512' },
    { file: 'apple-touch-icon.png', size: 180, name: 'FR-22-apple-touch-icon-180' },
  ]) {
    await page.setContent(
      `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1">` +
        `<body style="margin:0;padding:16px;background:#f7f2ec">` +
        `<img src="${BASE}icons/${file}" alt="" width="${size / dpr}" height="${size / dpr}" style="display:block">`,
    )
    const icon = page.locator('img')
    await icon.evaluate((img: HTMLImageElement) => img.decode())
    expect(await icon.evaluate((img: HTMLImageElement) => [img.naturalWidth, img.naturalHeight])).toEqual([
      size,
      size,
    ])
    await proof(name, icon)
  }
})
