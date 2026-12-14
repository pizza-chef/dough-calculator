import { execFileSync } from 'node:child_process'
import { describe, expect, test } from 'vitest'
import { buildSha, buildShaTags } from './build-sha.ts'

const shaA = 'a'.repeat(40)
const shaB = 'b'.repeat(40)
const noGit = () => {
  throw new Error('fatal: not a git repository')
}

describe('build stamp', () => {
  test('FR-23 in CI the build SHA is GITHUB_SHA', () => {
    expect(buildSha({ GITHUB_SHA: shaA }, () => shaB)).toBe(shaA)
    expect(buildSha({ GITHUB_SHA: shaA }, noGit)).toBe(shaA)
  })

  test('FR-23 locally the build SHA is `git rev-parse HEAD`', () => {
    expect(buildSha({}, () => `${shaB}\n`)).toBe(shaB)
    const head = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim()
    expect(buildSha({})).toBe(head)
  })

  test('FR-23 without GITHUB_SHA or git the build SHA is "dev"', () => {
    expect(buildSha({}, noGit)).toBe('dev')
    expect(buildSha({ GITHUB_SHA: '' }, () => '')).toBe('dev')
    // Anything that is not a commit SHA is ignored.
    expect(buildSha({ GITHUB_SHA: 'main"><script>' }, () => shaB)).toBe(shaB)
    expect(buildSha({}, () => 'HEAD')).toBe('dev')
  })

  test('FR-23 the build adds <meta name="build-sha"> to the head of index.html', () => {
    expect(buildShaTags(shaA)).toEqual([{ tag: 'meta', attrs: { name: 'build-sha', content: shaA }, injectTo: 'head' }])
  })
})
