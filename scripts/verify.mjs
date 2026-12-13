// `npm run verify`: unit and component tests (Vitest, JSON results), then every
// e2e test in all Playwright projects with PROOF=1 (videos on, JSON results),
// then the verification report. Every step runs even when an earlier one fails,
// so the report can show what failed; the exit code is non-zero if any step failed.
import { spawnSync } from 'node:child_process'
import { rmSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// Never let stale results from an earlier run end up in the report.
for (const file of ['test-results/vitest.json', 'test-results/playwright.json']) {
  rmSync(resolve(root, file), { force: true })
}

const steps = [
  { command: 'npx', args: ['vitest', 'run'], env: {} },
  { command: 'npx', args: ['playwright', 'test'], env: { PROOF: '1' } },
  { command: 'node', args: ['scripts/verification-report.mjs'], env: {} },
]

let failed = false
for (const { command, args, env } of steps) {
  const prefix = Object.entries(env)
    .map(([key, value]) => `${key}=${value} `)
    .join('')
  console.log(`\n> ${prefix}${command} ${args.join(' ')}\n`)
  const result = spawnSync(command, args, {
    cwd: root,
    stdio: 'inherit',
    // npx is a .cmd file on Windows, which needs a shell.
    shell: process.platform === 'win32',
    env: { ...process.env, ...env },
  })
  if (result.error || result.status !== 0) {
    failed = true
    console.error(`\n✗ ${command} ${args.join(' ')} failed${result.status != null ? ` (exit ${result.status})` : ''}`)
  }
}

process.exit(failed ? 1 : 0)
