<script lang="ts">
  import { tick } from 'svelte'
  import { formatGrams, type DoughResult } from '../lib/dough'

  interface Props {
    result: DoughResult
    locale?: string
  }

  let { result, locale }: Props = $props()

  const shown = (grams: number | null | undefined) => (grams == null ? null : formatGrams(grams, locale))

  const items = $derived([
    { key: 'flour', label: 'Flour', text: shown(result.totals?.flour) },
    { key: 'water', label: 'Water', text: shown(result.totals?.water) },
    { key: 'salt', label: 'Salt', text: shown(result.totals?.salt) },
    { key: 'yeast', label: 'Yeast', text: shown(result.totals?.yeast) },
  ])

  // The values are full size (1rem) whenever they fit. The bar only goes
  // compact for long totals (5 or more characters before the unit, 10 kg and
  // up), or when the values would overflow anyway (a very narrow screen or a
  // wide font). Only the overflow case needs a measurement.
  const long = $derived(items.some((item) => item.text !== null && item.text.length >= 5))
  let overflowing = $state(false)
  const compact = $derived(long || overflowing)
  let itemsEl = $state<HTMLElement>()

  /** Measures at full size (after the DOM update, before the next paint). */
  async function measure() {
    overflowing = false
    await tick()
    const el = itemsEl
    if (!el || long) return
    overflowing =
      el.scrollWidth > el.clientWidth || [...el.querySelectorAll('dd')].some((dd) => dd.scrollWidth > dd.clientWidth)
  }

  $effect(() => {
    // Re-measure whenever the shown values change.
    void items.map((item) => item.text).join('|')
    measure()
  })

  $effect(() => {
    const onResize = () => measure()
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  })
</script>

<!-- Sticks to the bottom of the screen while the inputs scroll, then settles
     in place just above the results (it is in the normal flow, so it never
     covers the results, the saved doughs or the last control). -->
<nav class="summary-bar" class:compact aria-label="Key totals" data-testid="summary-bar" data-compact={compact}>
  <a href="#results" class="bar-link">
    <dl class="items" bind:this={itemsEl}>
      {#each items as item (item.key)}
        <div class="item" data-item={item.key}>
          <dt>{item.label}</dt>
          <dd>
            {#if item.text === null}—{:else}{item.text}<span class="unit">{' g'}</span>{/if}
          </dd>
        </div>
      {/each}
    </dl>
    <span class="go"><span class="sr-only">Show full results</span><span aria-hidden="true">↓</span></span>
  </a>
</nav>

<style>
  .summary-bar {
    position: sticky;
    bottom: 0;
    z-index: 10;
    margin: 0 calc(-1 * var(--page-pad-x));
    padding: 0 var(--page-pad-x) env(safe-area-inset-bottom, 0px);
    background: var(--bar-bg);
    border-top: 1px solid var(--border);
    box-shadow: 0 -4px 12px rgb(0 0 0 / 0.12);
  }

  .bar-link {
    display: flex;
    align-items: center;
    gap: 0.5rem;
    min-height: var(--bar-h);
    color: var(--text);
    text-decoration: none;
    touch-action: manipulation;
  }

  .items {
    flex: 1;
    display: grid;
    /* Equal columns while the values fit; a long value (6-digit flour) takes
       room from the short ones instead of being cut off. */
    grid-template-columns: repeat(4, minmax(min-content, 1fr));
    gap: 0.25rem;
    /* Lets the bar measure an overflow here instead of growing past the screen. */
    min-width: 0;
    margin: 0;
  }

  .item {
    min-width: 0;
  }

  dt {
    font-size: 0.75rem;
    font-weight: 600;
    text-transform: uppercase;
    letter-spacing: 0.04em;
    color: var(--muted);
  }

  /* Never clipped: a cut-off "1189…" would read like a wrong number. Full
     size normally; the compact size fits the widest possible totals (6-digit
     flour and water, 4-digit salt and yeast) on a 320 px screen, also with wide
     fonts such as DejaVu Sans or Verdana (checked in e2e/mobile.spec.ts). */
  dd {
    margin: 0;
    font-size: 1rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

  .compact dd {
    font-size: clamp(0.75rem, 3.75vw, 1rem);
  }

  /* 13 px at full size. */
  .unit {
    font-size: 0.8125em;
    font-weight: 600;
    color: var(--muted);
  }

  .go {
    display: flex;
    align-items: center;
    justify-content: center;
    flex: none;
    width: 2.75rem;
    height: 2.75rem;
    border-radius: 50%;
    background: var(--accent);
    color: var(--accent-text);
    font-size: 1.25rem;
    font-weight: 700;
  }

  .bar-link:focus-visible {
    outline: 3px solid var(--focus);
    outline-offset: -3px;
  }
</style>
