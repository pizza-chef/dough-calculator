import { render, screen } from '@testing-library/svelte'
import { describe, expect, test } from 'vitest'
import { calculateDough, createDefaultInputs, type DoughInputs } from '../lib/dough'
import SummaryBar from './SummaryBar.svelte'

function renderBar(overrides: Partial<DoughInputs> = {}) {
  const result = calculateDough({ ...createDefaultInputs(), ...overrides })
  render(SummaryBar, { props: { result, locale: 'en' } })
  const bar = screen.getByTestId('summary-bar')
  const values = [...bar.querySelectorAll('dd')].map((dd) => dd.textContent)
  return { bar, values }
}

describe('SummaryBar', () => {
  test('FR-18 normal totals use the full-size bar', () => {
    const { bar, values } = renderBar()
    expect(values).toEqual(['595 g', '387 g', '16.7 g', '1.78 g'])
    expect(bar.dataset.compact).toBe('false')
    expect(bar.classList.contains('compact')).toBe(false)
  })

  test('FR-18 the bar is compact only when a shown total has 5 or more characters before the unit', () => {
    const four = renderBar({ balls: 21, ballWeight: 800 })
    expect(four.values[0]).toBe('9994 g')
    expect(four.bar.dataset.compact).toBe('false')
    four.bar.remove()

    const five = renderBar({ balls: 22, ballWeight: 800 })
    expect(five.values[0]).toBe('10470 g')
    expect(five.bar.dataset.compact).toBe('true')
    expect(five.bar.classList.contains('compact')).toBe(true)
  })

  test('FR-12 FR-18 dashes for invalid inputs keep the full-size bar', () => {
    const { bar, values } = renderBar({ hydrationPct: null })
    expect(values).toEqual(['—', '—', '—', '—'])
    expect(bar.dataset.compact).toBe('false')
  })
})
