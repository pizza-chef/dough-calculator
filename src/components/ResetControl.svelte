<script lang="ts">
  import { tick } from 'svelte'

  interface Props {
    onreset: () => void
  }

  let { onreset }: Props = $props()

  let confirming = $state(false)
  let done = $state(false)
  let confirmButton = $state<HTMLButtonElement>()
  let resetButton = $state<HTMLButtonElement>()

  async function ask() {
    done = false
    confirming = true
    await tick()
    confirmButton?.focus()
  }

  async function close(reset: boolean) {
    if (reset) {
      onreset()
      done = true
    }
    confirming = false
    await tick()
    resetButton?.focus()
  }
</script>

<div class="reset" data-testid="reset">
  {#if confirming}
    <div class="confirm" role="group" aria-labelledby="reset-question">
      <p id="reset-question">Reset all inputs to the defaults? Your saved doughs are kept.</p>
      <div class="actions">
        <button type="button" class="danger" bind:this={confirmButton} onclick={() => close(true)}>Reset inputs</button>
        <button type="button" onclick={() => close(false)}>Cancel</button>
      </div>
    </div>
  {:else}
    <button type="button" class="wide" bind:this={resetButton} onclick={ask}>Reset to defaults</button>
  {/if}
  <p class="sr-only" role="status" aria-live="polite">{done ? 'Inputs reset to the defaults.' : ''}</p>
</div>

<style>
  .reset {
    margin: 0.25rem 0 1rem;
  }

  .confirm {
    padding: 0.75rem;
    border: 2px solid var(--error);
    border-radius: var(--radius);
    background: var(--surface);
  }

  .confirm p {
    margin: 0 0 0.5rem;
    font-weight: 600;
  }

  .actions {
    display: flex;
    flex-wrap: wrap;
    gap: 0.5rem;
  }

  .wide {
    width: 100%;
  }
</style>
