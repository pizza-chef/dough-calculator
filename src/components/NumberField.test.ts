import { fireEvent, render, screen } from '@testing-library/svelte'
import { describe, expect, test } from 'vitest'
import NumberFieldHarness from '../test/NumberFieldHarness.svelte'

const valueOf = () => screen.getByTestId('value').textContent

function setup(props: Record<string, unknown> = {}) {
  render(NumberFieldHarness, { props })
  const input = screen.getByLabelText(/^Yeast/) as HTMLInputElement
  const minus = screen.getByRole('button', { name: 'Decrease Yeast' })
  const plus = screen.getByRole('button', { name: 'Increase Yeast' })
  return { input, minus, plus }
}

describe('NumberField', () => {
  test('FR-18 FR-19 is a text field with inputmode, not type=number', () => {
    const { input } = setup()
    expect(input.type).toBe('text')
    expect(input.getAttribute('inputmode')).toBe('decimal')
    expect(input.value).toBe('0.25')
  })

  test('FR-19 steppers change the value and round to the step (no floating-point noise)', async () => {
    const { input, minus, plus } = setup({ initial: 0.25 })
    await fireEvent.click(plus)
    expect(valueOf()).toBe('0.3')
    expect(input.value).toBe('0.3')
    await fireEvent.click(plus)
    expect(valueOf()).toBe('0.35')
    await fireEvent.click(minus)
    await fireEvent.click(minus)
    await fireEvent.click(minus)
    expect(valueOf()).toBe('0.2')
    expect(input.value).toBe('0.2')
  })

  test('FR-19 steppers clamp to the range', async () => {
    const { input, minus, plus } = setup({ initial: 2.9 })
    for (let i = 0; i < 5; i++) await fireEvent.click(plus)
    expect(valueOf()).toBe('3')
    expect(input.value).toBe('3')
    await fireEvent.input(input, { target: { value: '0.05' } })
    for (let i = 0; i < 3; i++) await fireEvent.click(minus)
    expect(valueOf()).toBe('0')
    // An out-of-range value jumps back into the range.
    await fireEvent.input(input, { target: { value: '7' } })
    await fireEvent.click(minus)
    expect(valueOf()).toBe('3')
  })

  test('FR-19 typing 2,8 gives 2.8; the raw text is kept while typing and reformatted on blur', async () => {
    const { input } = setup({ initial: 0.3, max: 5, step: 0.1 })
    await fireEvent.input(input, { target: { value: '2,' } })
    expect(valueOf()).toBe('2')
    expect(input.value).toBe('2,')
    await fireEvent.input(input, { target: { value: '2,8' } })
    expect(valueOf()).toBe('2.8')
    expect(input.value).toBe('2,8')
    await fireEvent.blur(input)
    expect(input.value).toBe('2.8')
    await fireEvent.input(input, { target: { value: '' } })
    expect(valueOf()).toBe('null')
    expect(input.value).toBe('')
    await fireEvent.blur(input)
    expect(input.value).toBe('')
  })

  test('FR-19 a value changed from outside replaces the text', async () => {
    const { input } = setup()
    await fireEvent.click(screen.getByRole('button', { name: 'Set from outside' }))
    expect(input.value).toBe('1.5')
  })

  test('FR-19 uses the locale decimal separator for display', () => {
    render(NumberFieldHarness, { props: { initial: 2.8, max: 5, locale: 'nl-NL' } })
    expect((screen.getByLabelText(/^Yeast/) as HTMLInputElement).value).toBe('2,8')
  })

  test('FR-12 FR-21 an out-of-range value shows the error linked with aria-describedby', async () => {
    const { input } = setup()
    expect(input.getAttribute('aria-invalid')).toBeNull()
    expect(input.getAttribute('aria-describedby')).toBe('field-unit field-hint')
    await fireEvent.input(input, { target: { value: '4' } })
    const error = screen.getByText('Enter a value from 0 to 3.')
    expect(error.id).toBe('field-error')
    expect(input.getAttribute('aria-invalid')).toBe('true')
    expect(input.getAttribute('aria-describedby')!.split(' ')).toContain('field-error')
    // The visible label is wired to the input.
    const label = document.querySelector('label[for="field"]')!
    expect(label.textContent).toContain('Yeast')
    await fireEvent.input(input, { target: { value: 'abc' } })
    expect(screen.getByText('Enter a number.').id).toBe('field-error')
    expect(input.value).toBe('abc')
    await fireEvent.input(input, { target: { value: '1' } })
    expect(screen.queryByText(/Enter a/)).toBeNull()
    expect(input.getAttribute('aria-describedby')).toBe('field-unit field-hint')
  })

  test('FR-19 an Arabic (Egypt) browser gets Latin digits, and Backspace and the steppers keep working', async () => {
    const { input, plus } = setup({ initial: 2.85, max: 5, locale: 'ar-EG' })
    expect(input.value).toBe('2.85')
    // One Backspace leaves "2.8", which must still be read as a number.
    await fireEvent.input(input, { target: { value: '2.8' } })
    expect(valueOf()).toBe('2.8')
    expect(screen.queryByText('Enter a number.')).toBeNull()
    await fireEvent.click(plus)
    expect(valueOf()).toBe('2.85')
    expect(input.value).toBe('2.85')
    // Digits typed on an Arabic keyboard are understood too.
    await fireEvent.input(input, { target: { value: '٣٫١' } })
    expect(valueOf()).toBe('3.1')
    await fireEvent.blur(input)
    expect(input.value).toBe('3.1')
  })

  test('FR-19 leaving a field rounds the value to what is shown (3 decimals), so the shown value is the one used', async () => {
    const { input } = setup({ initial: 0.25 })
    await fireEvent.input(input, { target: { value: '0.3333' } })
    expect(valueOf()).toBe('0.3333') // while typing the exact text is used
    await fireEvent.blur(input)
    expect(input.value).toBe('0.333')
    expect(valueOf()).toBe('0.333')
    await fireEvent.input(input, { target: { value: '2,34567' } })
    await fireEvent.blur(input)
    expect(input.value).toBe('2.346')
    expect(valueOf()).toBe('2.346')
    // A value that already fits is left alone.
    await fireEvent.input(input, { target: { value: '1.5' } })
    await fireEvent.blur(input)
    expect(valueOf()).toBe('1.5')
  })
})
