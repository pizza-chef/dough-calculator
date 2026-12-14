<script lang="ts">
  import { untrack } from 'svelte'
  import { formatNumber, parseNumber, stepValue } from '../lib/dough'

  interface Props {
    id: string
    label: string
    unit?: string
    value: number | null
    min: number
    max: number
    step: number
    inputmode?: 'decimal' | 'numeric'
    error?: string
    hint?: string
    locale?: string
    onchange: (value: number | null) => void
  }

  let {
    id,
    label,
    unit = '',
    value,
    min,
    max,
    step,
    inputmode = 'decimal',
    error,
    hint,
    locale,
    onchange,
  }: Props = $props()

  const format = (v: number | null) => (v === null ? '' : formatNumber(v, locale))

  // The raw text is kept while typing (so "2," or an empty field is not
  // overwritten) and only replaced when the value changes from outside.
  let text = $state(untrack(() => format(value)))

  $effect(() => {
    const external = value
    untrack(() => {
      if (parseNumber(text) !== external) text = format(external)
    })
  })

  const errorId = $derived(`${id}-error`)
  const hintId = $derived(`${id}-hint`)
  const unitId = $derived(`${id}-unit`)
  const unitWord = $derived(unit === '%' ? 'percent' : unit === 'g' ? 'grams' : unit)
  // The error comes first, then the unit and the hint.
  const describedBy = $derived(
    [error ? errorId : null, unit ? unitId : null, hint ? hintId : null].filter(Boolean).join(' ') || undefined,
  )

  function handleInput(event: Event & { currentTarget: HTMLInputElement }) {
    text = event.currentTarget.value
    onchange(parseNumber(text))
  }

  function handleBlur() {
    const parsed = parseNumber(text)
    if (parsed === null) return
    // Leaving the field shows at most 3 decimals; use that shown value too,
    // so what you see is what is calculated and saved (0.3333 → 0.333).
    const shown = parseNumber(formatNumber(parsed, 'en')) ?? parsed
    text = format(shown)
    if (shown !== parsed) onchange(shown)
  }

  function stepBy(direction: 1 | -1) {
    const next = stepValue(value, direction, { min, max, step })
    text = format(next)
    onchange(next)
  }
</script>

<div class="field" class:invalid={!!error}>
  <label class="label" for={id}>
    {label}
  </label>
  <div class="control">
    <button
      type="button"
      class="step"
      aria-label={`Decrease ${label}`}
      aria-controls={id}
      onclick={() => stepBy(-1)}>−</button
    >
    <div class="input-wrap">
      <input
        {id}
        type="text"
        {inputmode}
        autocomplete="off"
        spellcheck="false"
        enterkeyhint="done"
        value={text}
        aria-invalid={error ? 'true' : undefined}
        aria-describedby={describedBy}
        oninput={handleInput}
        onblur={handleBlur}
      />
      {#if unit}<span class="unit" id={unitId}
          ><span aria-hidden="true">{unit}</span><span class="sr-only">{unitWord}</span></span
        >{/if}
    </div>
    <button
      type="button"
      class="step"
      aria-label={`Increase ${label}`}
      aria-controls={id}
      onclick={() => stepBy(1)}>+</button
    >
  </div>
  {#if hint}<p class="hint" id={hintId}>{hint}</p>{/if}
  {#if error}<p class="error" id={errorId}>{error}</p>{/if}
</div>

<style>
  .field {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 0.75rem;
    row-gap: 0.25rem;
    padding: 0.5rem 0;
  }

  .label {
    font-weight: 600;
    line-height: 1.25;
  }

  .control {
    display: flex;
    align-items: stretch;
    gap: 0.25rem;
  }

  .step {
    min-width: 2.75rem;
    min-height: 2.75rem;
    padding: 0;
    border: 1px solid var(--border);
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    color: var(--text);
    font-size: 1.375rem;
    line-height: 1;
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }

  @media (hover: hover) {
    .step:hover {
      background: var(--accent-soft);
    }
  }

  .step:active {
    transform: translateY(1px);
  }

  .input-wrap {
    position: relative;
    display: flex;
    align-items: center;
  }

  input {
    width: 5.75rem;
    min-height: 2.75rem;
    padding: 0.375rem 1.75rem 0.375rem 0.5rem;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--text);
    font-size: 1.125rem;
    font-variant-numeric: tabular-nums;
    text-align: right;
  }

  input:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: 1px;
  }

  .unit {
    position: absolute;
    right: 0.5rem;
    color: var(--muted);
    font-size: 1rem;
    pointer-events: none;
  }

  .invalid input {
    border-color: var(--error);
    border-width: 2px;
  }

  .hint,
  .error {
    grid-column: 1 / -1;
    margin: 0;
    font-size: 0.9375rem;
  }

  .hint {
    color: var(--muted);
  }

  .error {
    color: var(--error);
    font-weight: 600;
  }

  @media (max-width: 359px) {
    .field {
      grid-template-columns: minmax(0, 1fr);
    }
    .control {
      justify-self: start;
    }
  }
</style>
