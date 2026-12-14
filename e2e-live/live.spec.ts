// FR-23: the deployed site. Run with `npm run verify:live` (LIVE_URL, default
// https://pizza-chef.github.io/dough-calculator/); the deploy workflow's smoke
// job runs it after every deploy with EXPECTED_SHA set to the deployed commit.
// Every test also fails on any console error or warning (the consoleGuard fixture).
import type { APIResponse, Page } from '@playwright/test'
import { expect, test } from '../e2e/fixtures.ts'
import { card, chooseType, openApp, row, setField } from '../e2e/helpers.ts'

const EXISTING_SITE = 'https://pizza-chef.github.io/dcainpruis.github.io/'

/** The live build-sha meta, or null when the deployed build has none. */
const liveBuildSha = (page: Page) =>
  page.evaluate(() => document.querySelector<HTMLMetaElement>('meta[name="build-sha"]')?.content ?? null)

/** Width and height from a PNG's IHDR chunk. */
function pngSize(bytes: Buffer): { width: number; height: number } {
  expect(bytes.subarray(1, 4).toString('latin1'), 'PNG signature').toBe('PNG')
  return { width: bytes.readUInt32BE(16), height: bytes.readUInt32BE(20) }
}

const expectOk = (response: APIResponse) => expect(response.status(), response.url()).toBe(200)

test('FR-23 the live page loads with no console errors', async ({ page, baseURL, proof }, testInfo) => {
  const messages: string[] = []
  page.on('console', (msg) => {
    if (msg.type() === 'error' || msg.type() === 'warning') messages.push(`${msg.type()}: ${msg.text()}`)
  })
  page.on('pageerror', (error) => messages.push(`pageerror: ${error.message}`))
  const response = await page.goto('./')
  expect(response?.status()).toBe(200)
  expect(page.url()).toBe(baseURL)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('Dough Calculator')
  await page.waitForLoadState('networkidle')
  expect(messages, 'console errors and warnings').toEqual([])
  // Recorded for the report: the commit the live site was built from.
  testInfo.annotations.push({ type: 'build-sha', description: (await liveBuildSha(page)) ?? 'none' })
  await proof('FR-23-live-page-loaded')
})

test('FR-23 the live site shows worked example 1 with the default inputs', async ({ page, proof }) => {
  await openApp(page)
  await expect(page.getByRole('radio', { name: 'Direct' })).toBeChecked()
  await expect(row(page, 'totals-card', 'flour')).toHaveText('595 g')
  await expect(row(page, 'totals-card', 'water')).toHaveText('387 g')
  await expect(row(page, 'totals-card', 'salt')).toHaveText('16.7 g')
  await expect(row(page, 'totals-card', 'yeast')).toHaveText('1.78 g')
  await expect(row(page, 'totals-card', 'total')).toHaveText('1000 g')
  await expect(page.getByTestId('summary-bar').locator('dd')).toHaveText(['595 g', '387 g', '16.7 g', '1.78 g'])
  await proof('FR-23-live-example-1-totals', card(page, 'totals-card'))
})

test('FR-23 the live site shows worked example 2 (poolish 30%, 0.05% final-mix yeast)', async ({ page, proof }) => {
  await openApp(page)
  await chooseType(page, 'Poolish')
  await setField(page, 'Preferment flour', '30')
  await setField(page, 'Preferment yeast (IDY)', '0.1')
  await setField(page, 'Final-mix yeast (IDY)', '0.05')
  await expect(row(page, 'preferment-card', 'flour')).toHaveText('179 g')
  await expect(row(page, 'preferment-card', 'water')).toHaveText('179 g')
  await expect(row(page, 'preferment-card', 'yeast')).toHaveText('0.18 g')
  await expect(row(page, 'final-mix-card', 'flour')).toHaveText('417 g')
  await expect(row(page, 'final-mix-card', 'water')).toHaveText('208 g')
  await expect(row(page, 'final-mix-card', 'salt')).toHaveText('16.7 g')
  await expect(row(page, 'final-mix-card', 'yeast')).toHaveText('0.30 g')
  await expect(row(page, 'final-mix-card', 'total')).toHaveText('1000 g')
  await proof('FR-23-live-example-2-poolish', card(page, 'preferment-card'))
  await proof('FR-23-live-example-2-final-mix', card(page, 'final-mix-card'))
})

test('FR-23 the live manifest and every icon it lists return 200 with the right content types', async ({
  page,
  request,
  baseURL,
  proof,
}) => {
  const manifestUrl = new URL('manifest.webmanifest', baseURL)
  const response = await request.get(manifestUrl.href)
  expectOk(response)
  expect(response.headers()['content-type']).toMatch(/^application\/(manifest\+)?json/)
  const manifest = await response.json()
  expect(manifest).toMatchObject({ name: 'Dough Calculator', start_url: manifestUrl.pathname.replace(/manifest\.webmanifest$/, '') })

  const icons: { src: string; sizes: string; type: string }[] = manifest.icons
  expect(icons.length).toBeGreaterThan(0)
  const loaded: { url: string; sizes: string; type: string }[] = []
  for (const icon of icons) {
    const url = new URL(icon.src, manifestUrl).href
    const iconResponse = await request.get(url)
    expectOk(iconResponse)
    expect(iconResponse.headers()['content-type'], url).toBe(icon.type)
    const size = Number(icon.sizes.split('x')[0])
    expect(pngSize(await iconResponse.body()), url).toEqual({ width: size, height: size })
    loaded.push({ url, sizes: icon.sizes, type: icon.type })
  }

  // Screenshot: the manifest's icons, loaded from the live site.
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width">
    <style>
      body { margin: 0; font: 14px/1.4 system-ui, sans-serif; color: #1f1a17; background: #fff; }
      main { width: fit-content; max-width: 100%; box-sizing: border-box; padding: 12px; }
      h1 { font-size: 15px; margin: 0 0 8px; }
      figure { display: inline-block; margin: 0 16px 8px 0; vertical-align: top; }
      img { display: block; width: 96px; height: 96px; border: 1px solid #ddd; }
      code { font-size: 12px; word-break: break-all; }
    </style>
    <main><h1>${manifestUrl.href}: 200, ${response.headers()['content-type']}</h1><div id="icons"></div></main>`)
  await page.locator('#icons').evaluate((box, list) => {
    for (const icon of list) {
      const figure = document.createElement('figure')
      const img = document.createElement('img')
      img.src = icon.url
      img.alt = icon.sizes
      const caption = document.createElement('figcaption')
      caption.innerHTML = `<code></code>`
      caption.querySelector('code')!.textContent = `${icon.sizes}: 200, ${icon.type}`
      figure.append(img, caption)
      box.append(figure)
    }
  }, loaded)
  await expect(page.locator('#icons img')).toHaveCount(icons.length)
  for (const img of await page.locator('#icons img').all()) {
    await expect.poll(() => img.evaluate((el: HTMLImageElement) => el.complete && el.naturalWidth > 0)).toBe(true)
  }
  await proof('FR-23-live-manifest-icons', page.locator('main'))
})

for (const width of [375, 320]) {
  test(`FR-23 the live site has no horizontal scroll at ${width} px`, async ({ page, proof }) => {
    await page.setViewportSize({ width, height: 700 })
    await openApp(page)
    const fits = () =>
      page.evaluate(() => ({
        doc: document.documentElement.scrollWidth <= window.innerWidth,
        body: document.body.scrollWidth <= window.innerWidth,
      }))
    expect(await fits()).toEqual({ doc: true, body: true })
    // Also with the results and saved doughs in view (the bottom of the page).
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight))
    expect(await fits()).toEqual({ doc: true, body: true })
    await page.evaluate(() => window.scrollTo(0, 0))
    await proof(`FR-23-live-${width}-no-horizontal-scroll`)
  })
}

test('FR-23 the existing site pizza-chef.github.io/dcainpruis.github.io/ still returns 200', async ({
  page,
  request,
  proof,
}) => {
  const response = await request.get(EXISTING_SITE)
  expectOk(response)
  const type = response.headers()['content-type']
  expect(type).toMatch(/^text\/html/)
  const bytes = (await response.body()).length
  expect(bytes).toBeGreaterThan(0)
  // Screenshot: the response, not the page itself (that site's content does not belong in this repo's proof).
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width">
    <style>
      body { margin: 0; font: 14px/1.5 system-ui, sans-serif; color: #1f1a17; background: #fff; }
      main { width: fit-content; max-width: 100%; box-sizing: border-box; padding: 12px; }
      h1 { font-size: 15px; margin: 0 0 6px; }
      dl { display: grid; grid-template-columns: auto 1fr; gap: 2px 12px; margin: 0; }
      dt { font-weight: 600; } dd { margin: 0; font-family: ui-monospace, Consolas, monospace; word-break: break-all; }
    </style>
    <main><h1>Existing site still served</h1><dl id="facts"></dl></main>`)
  await page.locator('#facts').evaluate((dl, facts) => {
    for (const [term, value] of facts) {
      const dt = document.createElement('dt')
      dt.textContent = term
      const dd = document.createElement('dd')
      dd.textContent = value
      dl.append(dt, dd)
    }
  }, [
    ['GET', EXISTING_SITE],
    ['Status', String(response.status())],
    ['Content-Type', type],
    ['Body', `${bytes} bytes`],
  ])
  await proof('FR-23-live-existing-site-200', page.locator('main'))
})

// Only when EXPECTED_SHA is set (the deploy workflow's smoke job): the live
// build is the commit that was just deployed. Builds from before the build
// stamp existed have no build-sha meta, so the check cannot run against them.
const expectedSha = process.env.EXPECTED_SHA?.trim()
if (expectedSha) {
  test('FR-23 the live build-sha meta equals EXPECTED_SHA', async ({ page, request, proof }, testInfo) => {
    test.setTimeout(120_000)
    // The Pages CDN may still serve the previous index.html for a short while.
    let html = ''
    await expect
      .poll(
        async () => {
          const response = await request.get(`./?build-sha-check=${Date.now()}`, { headers: { 'Cache-Control': 'no-cache' } })
          html = await response.text()
          return /<meta name="build-sha" content="([^"]*)">/.exec(html)?.[1] ?? 'none'
        },
        { timeout: 60_000, intervals: [2_000, 5_000, 10_000] },
      )
      .toBe(expectedSha)
    await openApp(page)
    const sha = await liveBuildSha(page)
    testInfo.annotations.push({ type: 'build-sha', description: sha ?? 'none' })
    expect(sha).toBe(expectedSha)

    // Screenshot: the live <head>, with the stamp highlighted.
    const head = html.slice(0, html.indexOf('</head>') + '</head>'.length)
    await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width">
      <style>
        body { margin: 0; font: 13px/1.45 ui-monospace, Consolas, monospace; color: #1f1a17; background: #fff; }
        main { width: fit-content; max-width: 100%; box-sizing: border-box; padding: 12px; }
        h1 { font: 600 15px system-ui, sans-serif; margin: 0 0 8px; }
        pre { margin: 0; white-space: pre-wrap; word-break: break-all; }
        mark { background: #ffe08a; font-weight: 700; }
      </style>
      <main><h1 id="title"></h1><pre id="source"></pre></main>`)
    await page.locator('main').evaluate(
      (main, { source, title }) => {
        main.querySelector('#title')!.textContent = title
        const pre = main.querySelector('#source')!
        for (const line of source.split('\n')) {
          const el = document.createElement(line.includes('name="build-sha"') ? 'mark' : 'span')
          el.textContent = `${line}\n`
          pre.append(el)
        }
      },
      { source: head, title: `Live index.html <head>; EXPECTED_SHA = ${expectedSha}` },
    )
    await proof('FR-23-live-build-sha', page.locator('main'))
  })
}
