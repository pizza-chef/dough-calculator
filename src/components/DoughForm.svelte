<script lang="ts">
  import {
    DOUGH_TYPES,
    DOUGH_TYPE_LABELS,
    FIELD_SPECS,
    PREFERMENT_HYDRATION,
    describeError,
    getFieldValue,
    isPreferment,
    type DoughInputs,
    type DoughType,
    type NumberFieldKey,
  } from '../lib/dough'
  import { untrack } from 'svelte'
  import type { DoughState } from '../lib/state.svelte'
  import NumberField from './NumberField.svelte'
  import SegmentedControl from './SegmentedControl.svelte'

  interface Props {
    appState: DoughState
    locale?: string
  }

  let { appState, locale }: Props = $props()

  const typeOptions = DOUGH_TYPES.map((value) => ({ value, label: DOUGH_TYPE_LABELS[value] }))
  const doughType = $derived(appState.inputs.doughType)
  const prefType = $derived(isPreferment(doughType) ? doughType : null)
  const errors = $derived(appState.result.errors)

  const EXTRAS = ['oilPct', 'sugarPct', 'maltPct'] as const
  const usesExtras = (inputs: DoughInputs) => EXTRAS.some((key) => (inputs[key] ?? 0) !== 0)
  // "More ingredients" starts open when an extra is in use, and opens by itself on an error.
  let moreOpen = $state(untrack(() => usesExtras(appState.inputs)))
  $effect(() => {
    if (EXTRAS.some((key) => errors[key])) moreOpen = true
  })
  // Loading a saved dough (or a reset) replaces the inputs object: open the
  // section when the new inputs use an extra, so its field is not hidden.
  // Only the object itself is tracked, so typing 0 in an open field keeps it open.
  $effect(() => {
    const inputs = appState.inputs
    untrack(() => {
      if (usesExtras(inputs)) moreOpen = true
    })
  })

  const HINTS: Partial<Record<NumberFieldKey, string>> = {
    residuePct: 'Extra dough for what sticks to the bowl.',
    hydrationPct: 'Total water ÷ total flour, including the preferment.',
    wholeWheatPct: 'Share of the flour; the rest is white flour.',
    prefermentPct: 'Share of the total flour that goes into the preferment.',
    prefermentYeastPct: '% of the preferment flour.',
    finalYeastPct: 'Yeast added in the final mix, % of the total flour.',
  }
</script>

{#snippet field(key: NumberFieldKey)}
  {@const spec = FIELD_SPECS[key]}
  {@const error = errors[key]}
  <NumberField
    id={key}
    label={spec.label}
    unit={spec.unit}
    value={getFieldValue(appState.inputs, key)}
    min={spec.min}
    max={spec.max}
    step={spec.step}
    inputmode={spec.integer ? 'numeric' : 'decimal'}
    hint={HINTS[key]}
    error={error ? describeError(error, locale) : undefined}
    {locale}
    onchange={(value) => appState.setField(key, value)}
  />
{/snippet}

<section class="card" aria-labelledby="type-title">
  <h2 id="type-title" class="sr-only">Dough type</h2>
  <SegmentedControl
    name="dough-type"
    legend="Dough type"
    options={typeOptions}
    value={doughType}
    onchange={(value: DoughType) => appState.setDoughType(value)}
  />
</section>

<section class="card" aria-labelledby="batch-title">
  <h2 id="batch-title">Batch</h2>
  {@render field('balls')}
  {@render field('ballWeight')}
  {@render field('residuePct')}
</section>

<section class="card" aria-labelledby="formula-title">
  <h2 id="formula-title">Formula</h2>
  {@render field('hydrationPct')}
  {@render field('wholeWheatPct')}
  {@render field('saltPct')}
  {#if prefType}
    {@render field('finalYeastPct')}
  {:else}
    {@render field('yeastPct')}
  {/if}
  <details class="more" bind:open={moreOpen}>
    <summary><span>More ingredients <span class="muted">(oil, sugar / honey, malt)</span></span></summary>
    {@render field('oilPct')}
    {@render field('sugarPct')}
    {@render field('maltPct')}
  </details>
</section>

{#if prefType}
  <section class="card" aria-labelledby="preferment-title" data-testid="preferment-inputs">
    <h2 id="preferment-title">{DOUGH_TYPE_LABELS[prefType]} preferment</h2>
    {@render field('prefermentPct')}
    {@render field('prefermentYeastPct')}
    <div class="readonly">
      <span class="readonly-label">{DOUGH_TYPE_LABELS[prefType]} hydration</span>
      <span class="readonly-value" data-testid="preferment-hydration">{PREFERMENT_HYDRATION[prefType]}%</span>
      <span class="readonly-hint">Fixed for {prefType}.</span>
    </div>
  </section>
{/if}

<style>
  .more {
    margin-top: 0.25rem;
    border-top: 1px solid var(--border);
  }

  .more summary {
    display: flex;
    align-items: center;
    gap: 0.375rem;
    min-height: 2.75rem;
    padding: 0.5rem 0;
    font-weight: 600;
    cursor: pointer;
    list-style-position: inside;
  }

  .more summary::before {
    content: '▸';
    display: inline-block;
    width: 1rem;
    transition: transform 0.15s;
  }

  .more[open] summary::before {
    transform: rotate(90deg);
  }

  .more summary::-webkit-details-marker {
    display: none;
  }

  .more summary {
    list-style: none;
  }

  .muted {
    color: var(--muted);
    font-weight: 400;
  }

  .readonly {
    display: grid;
    grid-template-columns: minmax(0, 1fr) auto;
    align-items: center;
    column-gap: 0.75rem;
    padding: 0.5rem 0;
  }

  .readonly-label {
    font-weight: 600;
  }

  .readonly-value {
    min-width: 5.75rem;
    padding: 0.5rem 0.75rem;
    border-radius: var(--radius-sm);
    background: var(--surface-2);
    font-size: 1.125rem;
    font-weight: 700;
    text-align: right;
  }

  .readonly-hint {
    grid-column: 1 / -1;
    color: var(--muted);
    font-size: 0.9375rem;
  }
</style>
