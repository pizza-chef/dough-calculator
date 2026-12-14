<script lang="ts">
  import { formatGrams, type DoughResult } from '../lib/dough'

  interface Props {
    result: DoughResult
    locale?: string
  }

  let { result, locale }: Props = $props()

  const items = $derived([
    { key: 'flour', label: 'Flour', grams: result.totals?.flour ?? null },
    { key: 'water', label: 'Water', grams: result.totals?.water ?? null },
    { key: 'salt', label: 'Salt', grams: result.totals?.salt ?? null },
    { key: 'yeast', label: 'Yeast', grams: result.totals?.yeast ?? null },
  ])
</script>

<!-- Sticks to the bottom of the screen while the inputs scroll, then settles
     in place just above the results (it is in the normal flow, so it never
     covers the results, the saved doughs or the last control). -->
<nav class="summary-bar" aria-label="Key totals" data-testid="summary-bar">
  <a href="#results" class="bar-link">
    <dl class="items">
      {#each items as item (item.key)}
        <div class="item" data-item={item.key}>
          <dt>{item.label}</dt>
          <dd>
            {#if item.grams === null}—{:else}{formatGrams(item.grams, locale)}<span class="unit">{' g'}</span>{/if}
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

  /* Never clipped: a cut-off "1189…" would read like a wrong number. The
     widest possible totals (6-digit flour and water, 4-digit salt and yeast)
     fit a 320 px screen with this font size and the smaller unit, also with
     wide fonts such as DejaVu Sans or Verdana (checked in e2e/mobile.spec.ts). */
  dd {
    margin: 0;
    font-size: clamp(0.75rem, 3.75vw, 1rem);
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    white-space: nowrap;
  }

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
