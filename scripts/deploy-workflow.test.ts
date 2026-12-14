// @vitest-environment node
// The deploy workflow's smoke job (FR-23): after every deploy, the live checks
// run against the deployed URL and must find the deployed commit's build SHA.
// The workflow is read as text (there is no YAML parser among the dependencies),
// by job (2-space indent) and by step (6-space "- ").
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

const workflow = readFileSync(resolve(import.meta.dirname, '../.github/workflows/deploy.yml'), 'utf8').replace(/\r\n/g, '\n')
const lines = workflow.split('\n')
const jobsAt = lines.indexOf('jobs:')
const jobNames = lines.slice(jobsAt + 1).flatMap((line) => /^ {2}([\w-]+):$/.exec(line)?.[1] ?? [])

function job(name: string): string {
  const start = lines.indexOf(`  ${name}:`, jobsAt)
  expect(start, `job ${name}`).toBeGreaterThan(jobsAt)
  const end = lines.findIndex((line, i) => i > start && /^ {2}\S/.test(line))
  return lines.slice(start, end === -1 ? undefined : end).join('\n')
}

function steps(jobText: string): string[] {
  return jobText.split(/\n(?= {6}- )/).slice(1)
}

describe('deploy workflow', () => {
  test('FR-23 has three jobs: build, deploy, then smoke', () => {
    expect(jobNames).toEqual(['build', 'deploy', 'smoke'])
    expect(job('smoke')).toMatch(/^ {4}needs: deploy$/m)
    // The deployed URL is passed on from the deploy step.
    expect(job('deploy')).toMatch(/^ {4}outputs:\n {6}page_url: \$\{\{ steps\.deployment\.outputs\.page_url \}\}$/m)
  })

  test('FR-23 the smoke job installs, then runs the live checks with LIVE_URL = the deployed URL and EXPECTED_SHA = the commit', () => {
    const smokeSteps = steps(job('smoke'))
    const runs = smokeSteps.flatMap((step) => /^ {8}run: (.+)$/m.exec(step)?.[1] ?? /^ {6}- run: (.+)$/m.exec(step)?.[1] ?? [])
    expect(runs).toEqual(['npm ci', 'npx playwright install --with-deps chromium', 'npm run verify:live'])
    const live = smokeSteps.find((step) => step.includes('npm run verify:live'))!
    expect(live).toMatch(/^ {8}env:\n(?: {10}.+\n)* {10}LIVE_URL: \$\{\{ needs\.deploy\.outputs\.page_url \}\}$/m)
    expect(live).toMatch(/^ {10}EXPECTED_SHA: \$\{\{ github\.sha \}\}$/m)
    // Node and the code come first, as in the other jobs.
    expect(smokeSteps[0]).toMatch(/uses: actions\/checkout@/)
    expect(smokeSteps[1]).toMatch(/uses: actions\/setup-node@[\s\S]*node-version: 22/)
  })

  test('FR-23 the smoke job uploads test-results/ and playwright-report/ even when the checks fail', () => {
    const upload = steps(job('smoke')).find((step) => step.includes('actions/upload-artifact@'))!
    expect(upload).toMatch(/^ {8}if: always\(\)$/m)
    expect(upload).toMatch(/^ {12}test-results\/$/m)
    expect(upload).toMatch(/^ {12}playwright-report\/$/m)
  })
})
