<script lang="ts">
  import {
    DOUGH_TYPE_LABELS,
    PREFERMENT_HYDRATION,
    formatGrams,
    formatNumber,
    isPreferment,
    type DoughResult,
    type DoughType,
  } from '../lib/dough'

  interface Props {
    result: DoughResult
    doughType: DoughType
    locale?: string
  }

  let { result, doughType, locale }: Props = $props()

  interface Row {
    key: string
    label: string
    /** Grams, or null for "—". */
    grams: number | null
    sub?: boolean
    total?: boolean
  }

  const prefType = $derived(isPreferment(doughType) ? doughType : null)
  const prefLabel = $derived(prefType ? DOUGH_TYPE_LABELS[prefType] : '')

  const DASH_TOTALS: Row[] = [
    { key: 'flour', label: 'Flour', grams: null },
    { key: 'water', label: 'Water', grams: null },
    { key: 'salt', label: 'Salt', grams: null },
    { key: 'yeast', label: 'Yeast (IDY)', grams: null },
    { key: 'total', label: 'Total dough', grams: null, total: true },
  ]

  /** False for 0 and for amounts that would show as "0.00 g" (rows that are 0 are hidden). */
  const shown = (grams: number) => Math.round(grams * 100) > 0

  /** Flour, split into white / whole wheat sub-rows when there is whole wheat; a sub-row that is 0 is hidden. */
  function flourRows(flour: number, white: number, wholeWheat: number): Row[] {
    const rows: Row[] = [{ key: 'flour', label: 'Flour', grams: flour }]
    if (shown(wholeWheat)) {
      if (shown(white)) rows.push({ key: 'white-flour', label: 'White flour', grams: white, sub: true })
      rows.push({ key: 'whole-wheat', label: 'Whole wheat flour', grams: wholeWheat, sub: true })
    }
    return rows
  }

  function extraRows(oil: number, sugar: number, malt: number): Row[] {
    const rows: Row[] = []
    if (shown(oil)) rows.push({ key: 'oil', label: 'Oil', grams: oil })
    if (shown(sugar)) rows.push({ key: 'sugar', label: 'Sugar / honey', grams: sugar })
    if (shown(malt)) rows.push({ key: 'malt', label: 'Diastatic malt', grams: malt })
    return rows
  }

  const totalsRows = $derived.by((): Row[] => {
    const t = result.totals
    if (!t) return DASH_TOTALS
    return [
      ...flourRows(t.flour, t.whiteFlour, t.wholeWheatFlour),
      { key: 'water', label: 'Water', grams: t.water },
      { key: 'salt', label: 'Salt', grams: t.salt },
      { key: 'yeast', label: 'Yeast (IDY)', grams: t.yeast },
      ...extraRows(t.oil, t.sugar, t.malt),
      { key: 'total', label: 'Total dough', grams: t.total, total: true },
    ]
  })

  const prefermentRows = $derived.by((): Row[] => {
    const p = result.preferment
    if (!p) {
      return [
        { key: 'flour', label: 'Flour', grams: null },
        { key: 'water', label: 'Water', grams: null },
        { key: 'yeast', label: 'Yeast (IDY)', grams: null },
        { key: 'total', label: `Total ${prefLabel.toLowerCase()}`, grams: null, total: true },
      ]
    }
    return [
      ...flourRows(p.flour, p.whiteFlour, p.wholeWheatFlour),
      { key: 'water', label: 'Water', grams: p.water },
      { key: 'yeast', label: 'Yeast (IDY)', grams: p.yeast },
      { key: 'total', label: `Total ${prefLabel.toLowerCase()}`, grams: p.total, total: true },
    ]
  })

  const finalMixRows = $derived.by((): Row[] => {
    const f = result.finalMix
    if (!f) {
      return [
        { key: 'preferment', label: `${prefLabel} (all of it)`, grams: null },
        { key: 'flour', label: 'Flour', grams: null },
        { key: 'water', label: 'Water', grams: null },
        { key: 'salt', label: 'Salt', grams: null },
        { key: 'total', label: 'Total', grams: null, total: true },
      ]
    }
    const rows: Row[] = [{ key: 'preferment', label: `${prefLabel} (all of it)`, grams: f.preferment }]
    if (shown(f.flour)) rows.push(...flourRows(f.flour, f.whiteFlour, f.wholeWheatFlour))
    if (shown(f.water)) rows.push({ key: 'water', label: 'Water', grams: f.water })
    if (shown(f.salt)) rows.push({ key: 'salt', label: 'Salt', grams: f.salt })
    if (shown(f.yeast)) rows.push({ key: 'yeast', label: 'Yeast (IDY)', grams: f.yeast })
    rows.push(...extraRows(f.oil, f.sugar, f.malt))
    rows.push({ key: 'total', label: 'Total', grams: f.total, total: true })
    return rows
  })

  const grams = (value: number | null) => (value === null ? '—' : formatGrams(value, locale))
  const pct = (value: number) => `${formatNumber(value, locale)}%`
</script>

{#snippet rows(list: Row[])}
  <dl class="rows">
    {#each list as row (row.key)}
      <div class="row" class:sub={row.sub} class:total={row.total} data-row={row.key}>
        <dt>{row.label}</dt>
        <dd>
          <span class="num">{grams(row.grams)}</span>{#if row.grams !== null}<span class="unit">&nbsp;g</span>{/if}
        </dd>
      </div>
    {/each}
  </dl>
{/snippet}

<section id="results" class="results" aria-labelledby="results-title" tabindex="-1">
  <h2 id="results-title">Results</h2>

  {#if !result.valid}
    <p class="invalid-note" role="status">Check the highlighted inputs above to see the quantities.</p>
  {/if}

  <section class="card result-card" aria-labelledby="totals-title" data-testid="totals-card">
    <h3 id="totals-title">Totals</h3>
    {@render rows(totalsRows)}
    {#if result.totals}
      <!-- Spaces live inside the strings: Svelte trims whitespace at the start of a tag. -->
      <p class="ball-line" data-testid="ball-target">
        {`${formatNumber(result.totals.balls, locale)} × ${formatNumber(result.totals.ballWeight, locale)} g dough balls`}{#if result.totals.residuePct > 0}<span
            class="residue">{` + ${pct(result.totals.residuePct)} residue`}</span
          >{/if}
      </p>
    {/if}
  </section>

  {#if prefType}
    <section class="card result-card" aria-labelledby="pf-card-title" data-testid="preferment-card">
      <h3 id="pf-card-title">{prefLabel}</h3>
      {#if result.preferment}
        <p class="card-sub">
          {pct(result.preferment.prefermentPct)} of the flour · {pct(PREFERMENT_HYDRATION[prefType])} hydration
        </p>
      {:else}
        <p class="card-sub">{pct(PREFERMENT_HYDRATION[prefType])} hydration</p>
      {/if}
      {#each result.notes as note (note.code)}
        <p class="note" role="note" data-testid="note-{note.code}">{note.message}</p>
      {/each}
      {@render rows(prefermentRows)}
    </section>

    <section class="card result-card" aria-labelledby="final-card-title" data-testid="final-mix-card">
      <h3 id="final-card-title">Final mix</h3>
      <p class="card-sub">Mix the whole {prefType} with:</p>
      {@render rows(finalMixRows)}
    </section>
  {/if}
</section>

<style>
  .results:focus {
    outline: none;
  }

  .results > h2 {
    margin: 0 0 0.75rem;
  }

  .result-card h3 {
    margin: 0;
    font-size: 1.25rem;
  }

  .card-sub {
    margin: 0.125rem 0 0.25rem;
    color: var(--muted);
  }

  .rows {
    margin: 0.5rem 0 0;
  }

  .row {
    display: flex;
    align-items: baseline;
    justify-content: space-between;
    gap: 1rem;
    padding: 0.5rem 0;
    border-bottom: 1px solid var(--border);
  }

  .row:last-child {
    border-bottom: 0;
  }

  dt {
    font-size: 1.0625rem;
  }

  dd {
    margin: 0;
    white-space: nowrap;
    text-align: right;
  }

  .num {
    font-size: 1.625rem;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    letter-spacing: -0.01em;
  }

  .unit {
    font-size: 1.0625rem;
    color: var(--muted);
  }

  .row.sub {
    padding: 0.25rem 0 0.25rem 1rem;
    border-bottom-style: dashed;
  }

  .row.sub dt {
    color: var(--muted);
  }

  .row.sub .num {
    font-size: 1.25rem;
    font-weight: 600;
  }

  .row.total {
    margin-top: 0.25rem;
    border-top: 2px solid var(--text);
    border-bottom: 0;
  }

  .row.total dt {
    font-weight: 700;
  }

  .ball-line {
    margin: 0.25rem 0 0;
    color: var(--muted);
  }

  .residue {
    font-weight: 600;
    color: var(--text);
  }

  .note {
    margin: 0.5rem 0;
    padding: 0.625rem 0.75rem;
    border-left: 4px solid var(--note-border);
    border-radius: var(--radius-sm);
    background: var(--note-bg);
    color: var(--note-text);
  }

  .invalid-note {
    margin: 0 0 0.75rem;
    padding: 0.625rem 0.75rem;
    border-left: 4px solid var(--error);
    border-radius: var(--radius-sm);
    background: var(--error-soft);
    color: var(--text);
    font-weight: 600;
  }
</style>
