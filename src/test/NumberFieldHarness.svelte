<script lang="ts">
  // Test wrapper: holds the value in $state the way a parent would, and
  // validates it, so NumberField can be tested through several steps.
  import { untrack } from 'svelte'
  import NumberField from '../components/NumberField.svelte'

  interface Props {
    initial?: number | null
    min?: number
    max?: number
    step?: number
    label?: string
    unit?: string
    inputmode?: 'decimal' | 'numeric'
    locale?: string
  }

  let {
    initial = 0.25,
    min = 0,
    max = 3,
    step = 0.05,
    label = 'Yeast',
    unit = '%',
    inputmode = 'decimal',
    locale = 'en-US',
  }: Props = $props()

  let value = $state<number | null>(untrack(() => initial))

  const error = $derived(
    value === null
      ? 'Enter a number.'
      : value < min || value > max
        ? `Enter a value from ${min} to ${max}.`
        : undefined,
  )
</script>

<NumberField
  id="field"
  {label}
  {unit}
  {value}
  {min}
  {max}
  {step}
  {inputmode}
  {error}
  {locale}
  hint="A hint."
  onchange={(v) => (value = v)}
/>
<output data-testid="value">{value === null ? 'null' : String(value)}</output>
<button type="button" onclick={() => (value = 1.5)}>Set from outside</button>
