import { fireEvent, render, screen } from '@testing-library/svelte'
import { describe, expect, test, vi } from 'vitest'
import SegmentedControl from './SegmentedControl.svelte'

const options = [
  { value: 'direct', label: 'Direct' },
  { value: 'poolish', label: 'Poolish' },
  { value: 'biga', label: 'Biga' },
]

describe('SegmentedControl', () => {
  test('FR-01 FR-21 is a labelled radio group with one checked option', () => {
    render(SegmentedControl, { props: { name: 'dough-type', legend: 'Dough type', options, value: 'poolish', onchange: () => {} } })
    const group = screen.getByRole('radiogroup', { name: 'Dough type' })
    expect(group).toBeTruthy()
    const radios = screen.getAllByRole('radio') as HTMLInputElement[]
    expect(radios.map((r) => r.value)).toEqual(['direct', 'poolish', 'biga'])
    expect(radios.map((r) => r.checked)).toEqual([false, true, false])
    expect((screen.getByRole('radio', { name: 'Biga' }) as HTMLInputElement).name).toBe('dough-type')
  })

  test('FR-01 choosing an option calls onchange with its value', async () => {
    const onchange = vi.fn()
    render(SegmentedControl, { props: { name: 'dough-type', legend: 'Dough type', options, value: 'direct', onchange } })
    await fireEvent.click(screen.getByRole('radio', { name: 'Biga' }))
    expect(onchange).toHaveBeenCalledWith('biga')
  })
})
