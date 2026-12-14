// @vitest-environment node
import { resolve } from 'node:path'
import { afterEach, describe, expect, test, vi } from 'vitest'

const root = resolve(import.meta.dirname, '..')

/** Imports a Playwright config fresh, so it reads the current environment. */
async function load(file: string) {
  vi.resetModules()
  return (await import(`../${file}`)).default
}

afterEach(() => {
  vi.unstubAllEnvs()
})

describe('Playwright configs', () => {
  test('FR-23 the live config: the live site (no web server), the same two projects, 2 retries, JSON results', async () => {
    vi.stubEnv('LIVE_URL', '')
    vi.stubEnv('EXPECTED_SHA', '')
    const live = await load('playwright.live.config.ts')
    const local = await load('playwright.config.ts')
    expect(resolve(root, live.testDir)).toBe(resolve(root, 'e2e-live'))
    expect(live.webServer).toBeUndefined()
    expect(live.use.baseURL).toBe('https://pizza-chef.github.io/dough-calculator/')
    expect(live.retries).toBe(2)
    expect(live.reporter).toContainEqual(['json', { outputFile: 'test-results/live-results.json' }])
    expect(live.metadata).toEqual({ liveUrl: 'https://pizza-chef.github.io/dough-calculator/', expectedSha: null })
    expect(live.projects).toEqual(local.projects)
    expect(live.projects.map((p: { name: string }) => p.name)).toEqual(['mobile', 'desktop'])
  })

  test('FR-23 LIVE_URL and EXPECTED_SHA come from the environment', async () => {
    vi.stubEnv('LIVE_URL', 'https://example.test/dough-calculator')
    vi.stubEnv('EXPECTED_SHA', 'a'.repeat(40))
    const live = await load('playwright.live.config.ts')
    // A trailing slash is added, so relative URLs stay under the app's path.
    expect(live.use.baseURL).toBe('https://example.test/dough-calculator/')
    expect(live.metadata).toEqual({ liveUrl: 'https://example.test/dough-calculator/', expectedSha: 'a'.repeat(40) })
  })

  test('FR-23 e2e-live/ is not part of the normal e2e run or of Vitest', async () => {
    const local = await load('playwright.config.ts')
    expect(resolve(root, local.testDir)).toBe(resolve(root, 'e2e'))
    const vite = await load('vite.config.ts')
    expect(vite.test.include.some((glob: string) => glob.startsWith('e2e-live'))).toBe(false)
    expect(vite.test.exclude).toContain('e2e-live/**')
  })
})
