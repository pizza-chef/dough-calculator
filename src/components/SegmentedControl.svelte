<script lang="ts" generics="T extends string">
  interface Option {
    value: T
    label: string
  }

  interface Props {
    name: string
    legend: string
    options: readonly Option[]
    value: T
    onchange: (value: T) => void
  }

  let { name, legend, options, value, onchange }: Props = $props()

  const legendId = $derived(`${name}-legend`)
</script>

<!-- Native radio inputs give radio-group semantics, Tab into the group and
     arrow-key selection for free; they are styled as a segmented control. -->
<fieldset class="segmented" role="radiogroup" aria-labelledby={legendId}>
  <legend id={legendId} class="legend">{legend}</legend>
  <div class="segments">
    {#each options as option (option.value)}
      <label class="segment" class:checked={option.value === value}>
        <input
          type="radio"
          {name}
          value={option.value}
          checked={option.value === value}
          onchange={() => onchange(option.value)}
        />
        <span>{option.label}</span>
      </label>
    {/each}
  </div>
</fieldset>

<style>
  .segmented {
    margin: 0;
    padding: 0;
    border: 0;
    min-width: 0;
  }

  .legend {
    padding: 0;
    margin-bottom: 0.5rem;
    font-weight: 600;
  }

  .segments {
    display: grid;
    grid-auto-columns: minmax(0, 1fr);
    grid-auto-flow: column;
    gap: 0.25rem;
    padding: 0.25rem;
    border: 1px solid var(--border);
    border-radius: var(--radius);
    background: var(--surface-2);
  }

  .segment {
    position: relative;
    display: flex;
    align-items: center;
    justify-content: center;
    min-height: 2.75rem;
    padding: 0.25rem 0.5rem;
    border-radius: calc(var(--radius) - 0.25rem);
    font-weight: 600;
    color: var(--text);
    cursor: pointer;
    touch-action: manipulation;
    user-select: none;
    -webkit-user-select: none;
  }

  /* The real radio covers the whole segment (so it is a 44 px target) but is invisible. */
  .segment input {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    margin: 0;
    opacity: 0;
    cursor: pointer;
  }

  .segment.checked {
    background: var(--accent);
    color: var(--accent-text);
    box-shadow: 0 1px 3px rgb(0 0 0 / 0.2);
  }

  .segment:has(input:focus-visible) {
    outline: 3px solid var(--focus);
    outline-offset: 2px;
  }
</style>
