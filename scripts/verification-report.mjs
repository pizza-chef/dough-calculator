// Builds docs/VERIFICATION.md and docs/verification/ from the test results.
//
// Inputs: TASKS.md (the spec), docs/functional-requirements.json,
// test-results/vitest.json and test-results/playwright.json (written by
// `npm run verify`). The report is generated, never hand-edited. Exits
// non-zero when any requirement (other than "post-deploy" ones) is not proven
// on every Playwright project, any test failed or was skipped, or the FR list,
// flow FRs, post-deploy FRs or Playwright projects differ from TASKS.md.
import { execFileSync } from 'node:child_process'
import { closeSync, copyFileSync, existsSync, mkdirSync, openSync, readFileSync, readSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { dirname, relative, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const PATHS = {
  tasks: resolve(root, 'TASKS.md'),
  frs: resolve(root, 'docs/functional-requirements.json'),
  vitest: resolve(root, 'test-results/vitest.json'),
  playwright: resolve(root, 'test-results/playwright.json'),
  outDir: resolve(root, 'docs/verification'),
  report: resolve(root, 'docs/VERIFICATION.md'),
}
const OUT_LINK = 'verification' // docs/verification, relative to docs/VERIFICATION.md
const SIZE_BUDGET = 15 * 1024 * 1024
const MAX_IMAGE_WIDTH = 400 // CSS px an image is shown at in the report

const problems = []
const toPosix = (p) => p.split(sep).join('/')

function readJson(file, what) {
  if (!existsSync(file)) {
    problems.push(`${what} not found at ${toPosix(relative(root, file))}. Run \`npm run verify\`.`)
    return null
  }
  return JSON.parse(readFileSync(file, 'utf8'))
}

// ---------------------------------------------------------------------------
// FR tags
// ---------------------------------------------------------------------------

/** FR IDs at the start of a test or describe title: "FR-08 FR-11 poolish …" → [FR-08, FR-11]. */
function leadingTags(title) {
  const tags = []
  for (const word of title.trim().split(/[\s,]+/)) {
    if (/^FR-\d{2}$/.test(word)) tags.push(word)
    else break
  }
  return tags
}

const tagsOf = (titles) => [...new Set(titles.flatMap(leadingTags))].sort()

/** FR IDs at the start of an attachment name: "FR-01-FR-11-example-1" → [FR-01, FR-11]. */
function nameTags(name) {
  const tags = []
  let rest = name
  let match
  while ((match = /^(FR-\d{2})(?:-|$)/.exec(rest))) {
    tags.push(match[1])
    rest = rest.slice(match[0].length)
  }
  return tags
}

// ---------------------------------------------------------------------------
// Collect the test results
// ---------------------------------------------------------------------------

const frs = readJson(PATHS.frs, 'The FR list') ?? []
const frIds = new Set(frs.map((fr) => fr.id))

// ---------------------------------------------------------------------------
// The spec (TASKS.md) decides which FRs exist, which are multi-step flows,
// which are proven after deploy and which Playwright projects run, so the
// JSON cannot switch a rule off.
// ---------------------------------------------------------------------------

const tasks = existsSync(PATHS.tasks) ? readFileSync(PATHS.tasks, 'utf8') : ''
if (!tasks) problems.push('TASKS.md not found.')
const frIdsIn = (text) => text.match(/FR-\d{2}/g) ?? []
const sameList = (a, b) => a.length === b.length && a.every((x, i) => x === b[i])
const listText = (list) => list.join(', ') || 'none'

// "FR-01 … FR-23" in the intro, and the "| FR-xx | … |" rows of the FR table.
const lastId = /FR-01 … (FR-\d{2})/.exec(tasks)?.[1]
const expectedIds = lastId
  ? Array.from({ length: Number(lastId.slice(3)) }, (_, i) => `FR-${String(i + 1).padStart(2, '0')}`)
  : []
const specIds = [...tasks.matchAll(/^\| (FR-\d{2}) \|/gm)].map((m) => m[1])
// "Multi-step flows (FR-13, FR-14, …) also get a numbered screenshot sequence … and a .webm video."
const specFlows = frIdsIn(/Multi-step flows \(([^)]*)\)/.exec(tasks)?.[1] ?? '').sort()
// "FR-23 is marked `"proof": "post-deploy"`"
const specPostDeploy = [...tasks.matchAll(/(FR-\d{2}) is marked `"proof": "post-deploy"`/g)].map((m) => m[1]).sort()
// "Two projects: `mobile` (…) and `desktop` (…)"
const specProjects = (/Two projects: `([\w-]+)` \([^)]*\) and `([\w-]+)`/.exec(tasks)?.slice(1) ?? []).sort()

if (tasks) {
  if (!lastId || specIds.length === 0) problems.push('Could not read the FR list from TASKS.md.')
  else if (!sameList(specIds, expectedIds)) {
    problems.push(`The FR table in TASKS.md lists ${listText(specIds)}; expected FR-01 to ${lastId} in order.`)
  }
  if (specFlows.length === 0) problems.push('Could not read the multi-step flow FRs from TASKS.md.')
  if (specPostDeploy.length === 0) problems.push('Could not read the post-deploy FRs from TASKS.md.')
  if (specProjects.length !== 2) problems.push('Could not read the Playwright projects from TASKS.md.')
}
const jsonIds = frs.map((fr) => fr.id)
if (!sameList(jsonIds, expectedIds)) {
  const missing = expectedIds.filter((id) => !jsonIds.includes(id))
  const extra = jsonIds.filter((id) => !expectedIds.includes(id))
  problems.push(
    `docs/functional-requirements.json must list FR-01 to ${lastId ?? '?'} in order` +
      ` (missing: ${listText(missing)}; extra: ${listText(extra)}; found: ${listText(jsonIds)}).`,
  )
}
const jsonFlows = frs.filter((fr) => fr.flow === true).map((fr) => fr.id).sort()
if (!sameList(jsonFlows, specFlows)) {
  problems.push(`Flow FRs in docs/functional-requirements.json are ${listText(jsonFlows)}, but TASKS.md lists ${listText(specFlows)}.`)
}
const jsonPostDeploy = frs.filter((fr) => fr.proof === 'post-deploy').map((fr) => fr.id).sort()
if (!sameList(jsonPostDeploy, specPostDeploy)) {
  problems.push(
    `Post-deploy FRs in docs/functional-requirements.json are ${listText(jsonPostDeploy)}, but TASKS.md lists ${listText(specPostDeploy)}.`,
  )
}
const isFlow = (fr) => specFlows.includes(fr.id) || fr.flow === true
const isPostDeploy = (fr) => specPostDeploy.includes(fr.id) && fr.proof === 'post-deploy'
const vitest = readJson(PATHS.vitest, 'The Vitest JSON results')
const playwright = readJson(PATHS.playwright, 'The Playwright JSON results')

/** @type {{kind: 'unit'|'component'|'e2e', file: string, title: string, project?: string, status: 'passed'|'failed'|'skipped', tags: string[], attachments: {name: string, contentType: string, path?: string}[]}[]} */
const tests = []

if (vitest) {
  for (const file of vitest.testResults) {
    const rel = toPosix(relative(root, file.name))
    const kind = /^src\/components\/|^src\/App\.test\.ts$/.test(rel) ? 'component' : 'unit'
    if (file.status === 'failed' && file.assertionResults.length === 0) {
      problems.push(`Vitest could not run ${rel}: ${(file.message || 'unknown error').split('\n')[0]}`)
    }
    for (const result of file.assertionResults) {
      const titles = [...result.ancestorTitles, result.title]
      tests.push({
        kind,
        file: rel,
        title: titles.join(' › '),
        status: result.status === 'passed' ? 'passed' : result.status === 'failed' ? 'failed' : 'skipped',
        tags: tagsOf(titles),
        attachments: [],
      })
    }
  }
}

const projects = new Map() // name → { viewport, deviceScaleFactor }
if (playwright) {
  for (const project of playwright.config.projects) {
    projects.set(project.name, {
      viewport: project.metadata?.viewport ?? '',
      deviceScaleFactor: Number(project.metadata?.deviceScaleFactor) || 1,
    })
  }
  const configured = [...projects.keys()].sort()
  if (specProjects.length === 2 && !sameList(configured, specProjects)) {
    problems.push(`Playwright projects are ${listText(configured)}, but TASKS.md lists ${listText(specProjects)}.`)
  }
  for (const error of playwright.errors ?? []) {
    problems.push(`Playwright error: ${(error.message || String(error)).split('\n')[0]}`)
  }
  const walk = (suite, titles, file) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const result = test.results.at(-1)
        const status = test.status === 'skipped' ? 'skipped' : test.status === 'expected' ? 'passed' : 'failed'
        tests.push({
          kind: 'e2e',
          file,
          title: [...titles, spec.title].join(' › '),
          project: test.projectName,
          status,
          tags: tagsOf([...titles, spec.title]),
          attachments: result?.attachments ?? [],
        })
      }
    }
    for (const child of suite.suites ?? []) walk(child, [...titles, child.title], file)
  }
  // The top-level suites are the spec files; their titles are not part of the test names.
  for (const suite of playwright.suites) walk(suite, [], `e2e/${toPosix(suite.file)}`)
}

const projectNames = [...projects.keys()]

for (const test of tests) {
  const where = `${test.kind} ${test.file} › ${test.title}${test.project ? ` [${test.project}]` : ''}`
  if (test.status === 'failed') problems.push(`Failing test: ${where}`)
  if (test.status === 'skipped') problems.push(`Skipped test: ${where}`)
  for (const tag of test.tags) {
    if (!frIds.has(tag)) problems.push(`Unknown requirement ${tag} in ${where}`)
  }
  for (const attachment of test.attachments) {
    for (const tag of nameTags(attachment.name)) {
      if (!test.tags.includes(tag)) {
        problems.push(`Screenshot "${attachment.name}" names ${tag}, but its test is not tagged ${tag}: ${where}`)
      }
    }
  }
}

// ---------------------------------------------------------------------------
// Proof per requirement
// ---------------------------------------------------------------------------

const isScreenshot = (a) => a.contentType === 'image/png' && a.path && a.name !== 'screenshot'
const isVideo = (a) => a.contentType === 'video/webm' && a.path
const safeName = (name) => name.replace(/[^A-Za-z0-9._-]+/g, '-')

/** Width and height of a PNG, from its IHDR chunk. */
function pngSize(file) {
  const buffer = Buffer.alloc(24)
  const fd = openSync(file, 'r')
  readSync(fd, buffer, 0, 24, 0)
  closeSync(fd)
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) }
}

const copies = new Map() // source path → file name in docs/verification

/** Copies a file into docs/verification once and returns its new name. */
function copyOnce(source, name) {
  if (!copies.has(source)) copies.set(source, name)
  return copies.get(source)
}

const report = frs.map((fr) => {
  const tagged = tests.filter((test) => test.tags.includes(fr.id))
  const passed = tagged.filter((test) => test.status === 'passed')
  const failed = tagged.filter((test) => test.status === 'failed')
  const count = (kind) => passed.filter((test) => test.kind === kind).length

  // Screenshots: from passing e2e tests tagged with this FR. A screenshot whose
  // name starts with FR IDs only counts for those IDs.
  const shots = new Map() // attachment name → { project → file }
  for (const test of passed.filter((t) => t.kind === 'e2e')) {
    for (const attachment of test.attachments.filter(isScreenshot)) {
      const named = nameTags(attachment.name)
      if (named.length > 0 && !named.includes(fr.id)) continue
      const file = copyOnce(attachment.path, `${safeName(attachment.name)}-${test.project}.png`)
      if (!shots.has(attachment.name)) shots.set(attachment.name, new Map())
      shots.get(attachment.name).set(test.project, file)
    }
  }

  // Videos: only for flow FRs, from the tests that record that FR's step sequence.
  const videos = []
  const steps = [...shots.keys()].filter((name) => name.startsWith(`${fr.id}-step-`))
  if (isFlow(fr)) {
    for (const test of passed.filter((t) => t.kind === 'e2e')) {
      const recordsSteps = test.attachments.some((a) => isScreenshot(a) && a.name.startsWith(`${fr.id}-step-`))
      if (!recordsSteps) continue
      for (const attachment of test.attachments.filter(isVideo)) {
        const n = videos.filter((v) => v.project === test.project).length
        const file = copyOnce(attachment.path, `${fr.id}-flow${n ? `-${n + 1}` : ''}-${test.project}.webm`)
        videos.push({ project: test.project, file, title: test.title })
      }
    }
  }

  // Every requirement needs its proof from each Playwright project (mobile and
  // desktop), so a test skipped or failing on one project leaves a gap.
  const gaps = []
  if (!isPostDeploy(fr)) {
    if (passed.length === 0) gaps.push('no passing test')
    if (failed.length > 0) gaps.push(`${failed.length} failing test(s)`)
    for (const project of projectNames) {
      if (![...shots.values()].some((byProject) => byProject.has(project))) gaps.push(`no screenshot from ${project}`)
      if (isFlow(fr)) {
        if (steps.filter((name) => shots.get(name).has(project)).length < 2) {
          gaps.push(`no numbered screenshot sequence (FR-xx-step-1, -2, …) from ${project}`)
        }
        if (!videos.some((v) => v.project === project)) gaps.push(`no video from ${project} (run with PROOF=1)`)
      }
    }
    if (projectNames.length === 0) gaps.push('no Playwright results')
  }
  for (const gap of gaps) problems.push(`${fr.id} is not proven: ${gap}`)

  const status = isPostDeploy(fr) ? 'post-deploy' : gaps.length === 0 ? 'ok' : 'gap'
  return { fr, tagged, passed, failed, count, shots, videos, gaps, status }
})

// ---------------------------------------------------------------------------
// Copy the proof files
// ---------------------------------------------------------------------------

rmSync(PATHS.outDir, { recursive: true, force: true })
mkdirSync(PATHS.outDir, { recursive: true })
let totalBytes = 0
for (const [source, name] of copies) {
  if (!existsSync(source)) {
    problems.push(`Attachment missing on disk: ${source}`)
    continue
  }
  copyFileSync(source, resolve(PATHS.outDir, name))
  totalBytes += statSync(source).size
}
const sizeMb = (totalBytes / 1024 / 1024).toFixed(1)
if (totalBytes > SIZE_BUDGET) {
  console.warn(`Warning: docs/verification is ${sizeMb} MB, above the 15 MB budget.`)
}

// ---------------------------------------------------------------------------
// Write docs/VERIFICATION.md
// ---------------------------------------------------------------------------

function git(...args) {
  try {
    return execFileSync('git', args, { cwd: root, encoding: 'utf8' }).trim()
  } catch {
    return ''
  }
}
const commit = git('rev-parse', '--short', 'HEAD') || 'unknown'
const branch = git('rev-parse', '--abbrev-ref', 'HEAD')
const dirty = git('status', '--porcelain', '--', '.', ':(exclude)docs/VERIFICATION.md', ':(exclude)docs/verification') !== ''

const escapeCell = (text) => String(text).replace(/\|/g, '\\|').replace(/\n/g, ' ')
const statusIcon = { ok: '✅', gap: '❌', 'post-deploy': '⏳' }
const kindCount = (kind, status) => tests.filter((t) => t.kind === kind && (!status || t.status === status)).length

function image(file, project, alt) {
  const { width } = pngSize(resolve(PATHS.outDir, file))
  const scale = projects.get(project)?.deviceScaleFactor ?? 1
  const shown = Math.min(Math.round(width / scale), MAX_IMAGE_WIDTH)
  return `<a href="${OUT_LINK}/${file}"><img src="${OUT_LINK}/${file}" width="${shown}" alt="${alt.replace(/"/g, '&quot;')}"></a>`
}

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`
const proven = report.filter((r) => r.status === 'ok').length
const required = report.filter((r) => r.status !== 'post-deploy').length
const lines = []
lines.push('# Verification report', '')
lines.push(
  '> Generated by `npm run verify` (`scripts/verification-report.mjs`) from the test results. Do not edit by hand.',
  '',
)
lines.push(`- **Run:** ${new Date().toISOString().replace('T', ' ').replace(/\.\d+Z$/, ' UTC')}`)
lines.push(`- **Commit:** \`${commit}\`${branch ? ` on \`${branch}\`` : ''}${dirty ? ' (with uncommitted changes)' : ''}`)
lines.push(
  `- **Tests:** unit ${kindCount('unit', 'passed')}/${kindCount('unit')} passed, ` +
    `component ${kindCount('component', 'passed')}/${kindCount('component')} passed, ` +
    `e2e ${kindCount('e2e', 'passed')}/${kindCount('e2e')} passed ` +
    `(Playwright projects: ${projectNames.map((n) => `${n} ${projects.get(n).viewport}`).join(', ')})`,
)
lines.push(
  `- **Result:** ${problems.length === 0 ? '✅' : '❌'} ${proven} of ${required} requirements proven` +
    `${report.some((r) => r.status === 'post-deploy') ? '; ⏳ = proven after deploy (Gate 7)' : ''}` +
    `${problems.length ? `; ${problems.length} problem(s), see [Problems](#problems)` : ''}`,
)
lines.push(`- **Proof files:** ${copies.size} in \`docs/verification/\` (${sizeMb} MB)`, '')

lines.push('## Summary', '')
lines.push('| FR | Requirement | Unit | Component | E2E | Status | Proof |')
lines.push('|---|---|---:|---:|---:|:---:|---|')
for (const r of report) {
  const proof =
    r.status === 'post-deploy'
      ? 'after deploy (Gate 7)'
      : `[${plural(r.shots.size, 'screenshot')}${r.videos.length ? `, ${plural(r.videos.length, 'video')}` : ''}](#${r.fr.id.toLowerCase()})`
  lines.push(
    `| ${r.fr.id} | ${escapeCell(r.fr.title)} | ${r.count('unit')} | ${r.count('component')} | ${r.count('e2e')} | ${statusIcon[r.status]} | ${proof} |`,
  )
}
lines.push('', 'Counts are passing tests; e2e tests count once per Playwright project.', '')

for (const r of report) {
  lines.push(`## ${r.fr.id}`, '')
  lines.push(`${statusIcon[r.status]} ${r.fr.title}`, '')
  if (r.status === 'post-deploy') {
    lines.push('Proven after the deploy to GitHub Pages (Gate 7 in `TASKS.md`), not by this test run.', '')
  }
  if (r.gaps.length) lines.push(`**Not proven:** ${r.gaps.join('; ')}.`, '')

  if (r.tagged.length) {
    lines.push('**Tests**', '')
    const grouped = new Map()
    for (const test of r.tagged) {
      const key = `${test.kind}|${test.file}|${test.title}`
      if (!grouped.has(key)) grouped.set(key, { ...test, results: [] })
      grouped.get(key).results.push(test)
    }
    for (const group of grouped.values()) {
      const allPassed = group.results.every((t) => t.status === 'passed')
      const icon = allPassed ? '✅' : group.results.some((t) => t.status === 'failed') ? '❌' : '⏭️'
      const where = group.kind === 'e2e' ? ` (${group.results.map((t) => `${t.project}: ${t.status}`).join(', ')})` : ''
      lines.push(`- ${icon} ${group.kind} · \`${group.file}\` · ${group.title}${where}`)
    }
    lines.push('')
  }

  if (r.shots.size) {
    lines.push('**Screenshots**', '')
    lines.push(`| Screenshot | ${projectNames.map((n) => `${n} (${projects.get(n).viewport})`).join(' | ')} |`)
    lines.push(`|---|${projectNames.map(() => '---').join('|')}|`)
    for (const [name, byProject] of r.shots) {
      const caption = name.replace(/^(FR-\d{2}-)+/, '').replace(/-/g, ' ')
      const cells = projectNames.map((project) => {
        const file = byProject.get(project)
        return file ? image(file, project, `${name} (${project})`) : '—'
      })
      lines.push(`| ${escapeCell(caption)} | ${cells.join(' | ')} |`)
    }
    lines.push('')
  }

  if (r.videos.length) {
    lines.push(
      `**Videos:** ${r.videos.map((v) => `[${v.project}](${OUT_LINK}/${v.file})`).join(' · ')} (WebM, download to play)`,
      '',
    )
  }
}

const untagged = tests.filter((test) => test.tags.length === 0)
if (untagged.length) {
  lines.push('## Tests without an FR tag', '')
  lines.push('These pass or fail like any other test but do not count as proof for a requirement.', '')
  for (const test of untagged) {
    lines.push(`- ${test.status === 'passed' ? '✅' : '❌'} ${test.kind} · \`${test.file}\` · ${test.title}${test.project ? ` (${test.project})` : ''}`)
  }
  lines.push('')
}

lines.push('## Problems', '')
lines.push(problems.length ? problems.map((p) => `- ${p}`).join('\n') : 'None.', '')

writeFileSync(PATHS.report, lines.join('\n'))

// ---------------------------------------------------------------------------
// Console summary and exit code
// ---------------------------------------------------------------------------

console.log(`\nVerification report: docs/VERIFICATION.md (${copies.size} proof files, ${sizeMb} MB)`)
for (const r of report) {
  const detail = r.status === 'post-deploy' ? 'post-deploy' : r.gaps.join('; ') || `${plural(r.shots.size, 'screenshot')}, ${plural(r.videos.length, 'video')}`
  console.log(`  ${statusIcon[r.status]} ${r.fr.id}  unit ${r.count('unit')}  component ${r.count('component')}  e2e ${r.count('e2e')}  ${detail}`)
}
if (problems.length) {
  console.error(`\n${problems.length} problem(s):`)
  for (const problem of problems) console.error(`  - ${problem}`)
  process.exit(1)
}
console.log(`\nAll ${required} requirements proven.`)
