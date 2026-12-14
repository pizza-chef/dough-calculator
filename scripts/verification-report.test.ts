// @vitest-environment node
// Runs scripts/verification-report.mjs against synthetic test results in a
// temporary folder (VERIFY_REPORT_ROOT), with the real TASKS.md and FR list.
import { spawnSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { afterEach, describe, expect, test } from 'vitest'

const repo = resolve(import.meta.dirname, '..')
const frs: { id: string; flow?: boolean }[] = JSON.parse(readFileSync(join(repo, 'docs/functional-requirements.json'), 'utf8'))
const PROJECTS = [
  { name: 'mobile', metadata: { viewport: '375 × 812', deviceScaleFactor: 2 } },
  { name: 'desktop', metadata: { viewport: '1280 × 800', deviceScaleFactor: 1 } },
]
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==',
  'base64',
)
const LIVE_URL = 'https://pizza-chef.github.io/dough-calculator/'
const SHA = 'c'.repeat(40)

type Attachment = { name: string; contentType: string; path: string }
type PwTest = { projectName: string; status: string; annotations?: object[]; results: { attachments: Attachment[] }[] }

let roots: string[] = []
afterEach(() => {
  for (const root of roots) rmSync(root, { recursive: true, force: true })
  roots = []
})

function setup() {
  const root = mkdtempSync(join(tmpdir(), 'verify-report-'))
  roots.push(root)
  mkdirSync(join(root, 'docs'), { recursive: true })
  mkdirSync(join(root, 'test-results/files'), { recursive: true })
  copyFileSync(join(repo, 'TASKS.md'), join(root, 'TASKS.md'))
  copyFileSync(join(repo, 'docs/functional-requirements.json'), join(root, 'docs/functional-requirements.json'))
  let n = 0
  const file = (contentType: string, name: string): Attachment => {
    const path = join(root, 'test-results/files', `${++n}.${contentType === 'image/png' ? 'png' : 'webm'}`)
    writeFileSync(path, contentType === 'image/png' ? PNG : 'webm')
    return { name, contentType, path }
  }
  const write = (name: string, data: unknown) => writeFileSync(join(root, 'test-results', name), JSON.stringify(data))

  // A unit test per FR, and an e2e test per FR (except the post-deploy FR-23) on both projects.
  write('vitest.json', {
    testResults: [
      {
        name: join(root, 'src/lib/all.test.ts'),
        status: 'passed',
        assertionResults: frs.map((fr) => ({ ancestorTitles: [], title: `${fr.id} unit`, status: 'passed' })),
      },
    ],
  })
  const e2eTest = (id: string, projectName: string): PwTest => ({
    projectName,
    status: 'expected',
    results: [
      {
        attachments: [
          file('image/png', `${id}-shot`),
          ...(frs.find((fr) => fr.id === id)!.flow
            ? [file('image/png', `${id}-step-1`), file('image/png', `${id}-step-2`), file('video/webm', 'video')]
            : []),
        ],
      },
    ],
  })
  write('playwright.json', {
    config: { projects: PROJECTS },
    errors: [],
    suites: [
      {
        file: 'all.spec.ts',
        specs: frs
          .filter((fr) => fr.id !== 'FR-23')
          .map((fr) => ({ title: `${fr.id} e2e`, tests: PROJECTS.map((p) => e2eTest(fr.id, p.name)) })),
      },
    ],
  })

  /** A live test on both projects; `overrides` changes one project's result. */
  const liveTest = (title: string, overrides: Record<string, Partial<PwTest>> = {}) => ({
    title,
    tests: PROJECTS.map((p) => ({
      projectName: p.name,
      status: 'expected',
      annotations: [{ type: 'build-sha', description: SHA }],
      results: [{ attachments: [file('image/png', `FR-23-live-${title.length}`)] }],
      ...overrides[p.name],
    })),
  })
  const writeLive = (specs: object[], file = 'live.spec.ts') =>
    write('live-results.json', {
      config: { projects: PROJECTS, metadata: { liveUrl: LIVE_URL, expectedSha: null } },
      stats: { startTime: '2026-12-14T08:00:00.000Z' },
      errors: [],
      suites: [{ file, specs }],
    })

  const run = () => {
    const result = spawnSync(process.execPath, [join(repo, 'scripts/verification-report.mjs')], {
      env: { ...process.env, VERIFY_REPORT_ROOT: root },
      encoding: 'utf8',
    })
    const report = readFileSync(join(root, 'docs/VERIFICATION.md'), 'utf8')
    const fr23 = report.split('\n').find((line) => line.startsWith('| FR-23 |')) ?? ''
    return { status: result.status, output: result.stdout + result.stderr, report, fr23 }
  }
  return { root, write, writeLive, liveTest, file, run }
}

describe('verification report: FR-23 from the live checks', () => {
  test('FR-23 without live results FR-23 stays ⏳ and the report exits 0', () => {
    const { run } = setup()
    const { status, fr23, report, output } = run()
    expect(output).toContain('All 22 requirements proven')
    expect(status).toBe(0)
    expect(fr23).toContain('⏳')
    expect(report).toContain('**Live checks:** not run')
  })

  test('FR-23 passing live tests with screenshots from both projects make FR-23 ✅, with the live URL, run time and build SHA', () => {
    const { writeLive, liveTest, run } = setup()
    writeLive([liveTest('FR-23 the live page loads'), liveTest('FR-23 worked example 1')])
    const { status, fr23, report, output } = run()
    expect(output).toContain('All 23 requirements proven')
    expect(status).toBe(0)
    expect(fr23).toContain('✅')
    expect(fr23).toMatch(/\| 1 \| 0 \| 0 \| 4 \| ✅ \|/) // unit, component, e2e, live
    expect(report).toContain(LIVE_URL)
    expect(report).toContain('2026-12-14 08:00:00 UTC')
    expect(report).toContain(SHA)
    expect(report).toContain('23 of 23 requirements proven')
    expect(report).toMatch(/FR-23-live-\d+-mobile\.png/)
  })

  test('FR-23 a failing live test makes FR-23 ❌ and the report exits 1', () => {
    const { writeLive, liveTest, run } = setup()
    writeLive([
      liveTest('FR-23 the live page loads'),
      liveTest('FR-23 worked example 1', { desktop: { status: 'unexpected' } }),
    ])
    const { status, fr23, output } = run()
    expect(status).toBe(1)
    expect(fr23).toContain('❌')
    expect(output).toContain('FR-23 is not proven')
    expect(output).toContain('Failing test: live e2e-live/live.spec.ts › FR-23 worked example 1 [desktop]')
  })

  test('FR-23 live tests without a screenshot from one project leave FR-23 ❌', () => {
    const { writeLive, liveTest, run } = setup()
    writeLive([liveTest('FR-23 the live page loads', { desktop: { results: [{ attachments: [] }] } })])
    const { status, fr23, output } = run()
    expect(status).toBe(1)
    expect(fr23).toContain('❌')
    expect(output).toContain('FR-23 is not proven: no live screenshot from desktop')
  })

  test('FR-23 a live test that passed on a retry (Pages CDN delay) counts as passed', () => {
    const { writeLive, liveTest, run } = setup()
    writeLive([liveTest('FR-23 the live page loads', { mobile: { status: 'flaky' } })])
    const { status, fr23, report } = run()
    expect(status).toBe(0)
    expect(fr23).toContain('✅')
    expect(report).toContain('mobile: passed on retry')
  })

  test('FR-23 live tests must be tagged FR-23, and must not run in Vitest or the normal e2e run', () => {
    const { writeLive, liveTest, write, root, run } = setup()
    writeLive([liveTest('FR-23 the live page loads'), liveTest('untagged live check')])
    const vitest = JSON.parse(readFileSync(join(root, 'test-results/vitest.json'), 'utf8'))
    vitest.testResults.push({
      name: join(root, 'e2e-live/live.spec.ts'),
      status: 'passed',
      assertionResults: [{ ancestorTitles: [], title: 'FR-23 picked up by Vitest', status: 'passed' }],
    })
    write('vitest.json', vitest)
    const { status, output } = run()
    expect(status).toBe(1)
    expect(output).toContain('Live test without the FR-23 tag: live e2e-live/live.spec.ts › untagged live check')
    expect(output).toContain('A live check ran outside `npm run verify:live`: unit e2e-live/live.spec.ts')
  })
})
