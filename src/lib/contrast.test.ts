/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, expect, test } from 'vitest'

// Vitest runs from the project root.
const css = readFileSync(resolve(process.cwd(), 'src/app.css'), 'utf8').replace(/\r\n/g, '\n')

// Reads the theme variables from app.css (light :root and the dark
// prefers-color-scheme :root) and checks WCAG AA contrast for every pair the
// UI uses: 4.5:1 for text, 3:1 for UI component boundaries and focus rings.

function parseVars(block: string): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const match of block.matchAll(/--([\w-]+):\s*(#[0-9a-fA-F]{6})\s*;/g)) vars[match[1]] = match[2]
  return vars
}

const lightBlock = css.slice(css.indexOf(':root {'), css.indexOf('@media (prefers-color-scheme: dark)'))
const darkStart = css.indexOf('@media (prefers-color-scheme: dark)')
const darkBlock = css.slice(darkStart, css.indexOf('}\n}', darkStart))
const THEMES = { light: parseVars(lightBlock), dark: parseVars(darkBlock) }

function luminance(hex: string): number {
  const channel = (i: number) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// [foreground, background] pairs used for text.
const TEXT_PAIRS: Array<[string, string]> = [
  ['text', 'bg'],
  ['text', 'surface'],
  ['text', 'surface-2'],
  ['text', 'bar-bg'],
  ['text', 'accent-soft'],
  ['text', 'error-soft'],
  ['muted', 'bg'],
  ['muted', 'surface'],
  ['muted', 'surface-2'],
  ['muted', 'bar-bg'],
  ['accent-text', 'accent'],
  ['error', 'surface'],
  ['error', 'bg'],
  ['surface', 'error'],
  ['note-text', 'note-bg'],
]

// Boundaries of controls and the focus ring (WCAG 1.4.11 non-text contrast).
const UI_PAIRS: Array<[string, string]> = [
  ['border-strong', 'surface'],
  ['border-strong', 'bg'],
  ['accent', 'surface-2'],
  ['focus', 'bg'],
  ['focus', 'surface'],
  ['error', 'surface'],
]

describe('colour contrast', () => {
  for (const [name, vars] of Object.entries(THEMES)) {
    test(`FR-20 FR-21 ${name} theme text colours meet WCAG AA (4.5:1)`, () => {
      expect(Object.keys(vars).length).toBeGreaterThan(15)
      for (const [fg, bg] of TEXT_PAIRS) {
        expect(vars[fg], `--${fg}`).toBeDefined()
        expect(vars[bg], `--${bg}`).toBeDefined()
        expect(contrast(vars[fg], vars[bg]), `${name}: --${fg} on --${bg}`).toBeGreaterThanOrEqual(4.5)
      }
    })

    test(`FR-20 FR-21 ${name} theme control borders and focus ring meet 3:1`, () => {
      for (const [fg, bg] of UI_PAIRS) {
        expect(contrast(vars[fg], vars[bg]), `${name}: --${fg} on --${bg}`).toBeGreaterThanOrEqual(3)
      }
    })
  }

  test('FR-20 the light and dark themes really differ', () => {
    expect(THEMES.light.bg).not.toBe(THEMES.dark.bg)
    expect(luminance(THEMES.light.bg)).toBeGreaterThan(0.7)
    expect(luminance(THEMES.dark.bg)).toBeLessThan(0.05)
  })
})
