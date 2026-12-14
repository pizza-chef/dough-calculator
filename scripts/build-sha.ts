// The build stamp: the commit SHA the build writes into index.html as
// <meta name="build-sha" content="…">, so the live site can be matched to the
// commit it was built from (the deploy workflow's smoke job checks it).
import { execFileSync } from 'node:child_process'
import type { HtmlTagDescriptor, Plugin } from 'vite'

/** Returns the output of `git rev-parse HEAD`; throws when git or the repository is missing. */
export type GitHead = () => string

const gitHead: GitHead = () =>
  execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })

// A full commit SHA (SHA-1, or SHA-256 for repositories that use it).
const isSha = (value: string | undefined): value is string => !!value && /^(?:[0-9a-f]{40}|[0-9a-f]{64})$/.test(value)

/** GITHUB_SHA in GitHub Actions, else `git rev-parse HEAD`, else "dev". */
export function buildSha(env: Record<string, string | undefined> = process.env, head: GitHead = gitHead): string {
  const fromCi = env.GITHUB_SHA?.trim()
  if (isSha(fromCi)) return fromCi
  try {
    const fromGit = head().trim()
    if (isSha(fromGit)) return fromGit
  } catch {
    // Not a git checkout, or git is not installed.
  }
  return 'dev'
}

/** The tag the build adds to the <head> of index.html. */
export function buildShaTags(sha: string): HtmlTagDescriptor[] {
  return [{ tag: 'meta', attrs: { name: 'build-sha', content: sha }, injectTo: 'head' }]
}

/** Vite plugin: stamps index.html with the build SHA (in builds and the dev server). */
export function buildShaPlugin(sha: string = buildSha()): Plugin {
  return { name: 'build-sha', transformIndexHtml: () => buildShaTags(sha) }
}
