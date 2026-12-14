import { buildSha } from '../scripts/build-sha.ts'
import { expect, test } from './fixtures.ts'
import { openApp } from './helpers.ts'

test('FR-23 the built index.html carries the commit SHA as <meta name="build-sha">', async ({ page, request, proof }) => {
  // GITHUB_SHA in CI, `git rev-parse HEAD` locally: the same value the build used.
  const expected = buildSha()
  expect(expected).toMatch(/^[0-9a-f]{40}$/)
  await openApp(page)
  await expect(page.locator('meta[name="build-sha"]')).toHaveAttribute('content', expected)

  // The served file itself has it once, inside <head>.
  const response = await request.get('./')
  expect(response.status()).toBe(200)
  const html = await response.text()
  const head = html.slice(0, html.indexOf('</head>') + '</head>'.length)
  expect(html.match(/<meta name="build-sha"[^>]*>/g)).toEqual([`<meta name="build-sha" content="${expected}">`])
  expect(head).toContain(`<meta name="build-sha" content="${expected}">`)

  // Screenshot: the served <head>, with the stamp highlighted.
  await page.setContent(`<!doctype html><meta name="viewport" content="width=device-width">
    <style>
      body { margin: 0; font: 13px/1.45 ui-monospace, Consolas, monospace; color: #1f1a17; background: #fff; }
      main { width: fit-content; max-width: 100%; box-sizing: border-box; padding: 12px; }
      h1 { font: 600 15px system-ui, sans-serif; margin: 0 0 8px; }
      pre { margin: 0; white-space: pre-wrap; word-break: break-all; }
      mark { background: #ffe08a; font-weight: 700; }
    </style>
    <main><h1>Served index.html: &lt;head&gt;</h1><pre id="source"></pre></main>`)
  await page.locator('#source').evaluate((pre, source) => {
    for (const line of source.split('\n')) {
      const el = document.createElement(line.includes('name="build-sha"') ? 'mark' : 'span')
      el.textContent = `${line}\n`
      pre.append(el)
    }
  }, head)
  await proof('FR-23-build-sha-meta-in-served-index-html', page.locator('main'))
})
