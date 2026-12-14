<script lang="ts">
  import { tick } from 'svelte'
  import type { DoughState } from '../lib/state.svelte'
  import { summarize, type SavedDough } from '../lib/storage'

  interface Props {
    appState: DoughState
    locale?: string
  }

  let { appState, locale }: Props = $props()

  let saving = $state(false)
  let saveName = $state('')
  let renamingId = $state<string | null>(null)
  let renameText = $state('')
  let confirmDeleteId = $state<string | null>(null)
  let status = $state('')

  let saveInput = $state<HTMLInputElement>()
  let renameInput = $state<HTMLInputElement>()
  let section = $state<HTMLElement>()

  const canSave = $derived(appState.canSave)
  const list = $derived(appState.savedByLastUsed)

  // Keyboard focus: the button that was pressed often disappears (a form or
  // confirmation replaces it, or the entry is deleted), and a moved entry can
  // lose it too. After each action focus goes to a sensible place instead of
  // falling back to <body>.
  type Target = { action: string; id?: string }

  function find(target: Target): HTMLElement | null {
    if (!section) return null
    let scope: ParentNode = section
    if (target.id !== undefined) {
      const entry = [...section.querySelectorAll<HTMLElement>('[data-id]')].find((el) => el.dataset.id === target.id)
      if (!entry) return null
      scope = entry
    }
    return scope.querySelector<HTMLElement>(`[data-action="${target.action}"]`)
  }

  /** After the DOM update, focuses the first target that exists and is enabled (else the heading). */
  async function focusAfterUpdate(...targets: Target[]) {
    await tick()
    for (const target of [...targets, { action: 'heading' }]) {
      const el = find(target)
      if (el && !(el as HTMLButtonElement).disabled) {
        el.focus()
        return
      }
    }
  }

  async function openSave() {
    saveName = summarize(appState.inputs, locale)
    saving = true
    await tick()
    saveInput?.focus()
    saveInput?.select()
  }

  function submitSave(event: SubmitEvent) {
    event.preventDefault()
    if (!canSave) return
    const name = saveName.trim() || summarize(appState.inputs, locale)
    if (appState.saveAs(name)) {
      status = `Saved “${name}”.`
      saving = false
      focusAfterUpdate({ action: 'open-save' })
    }
  }

  function cancelSave() {
    saving = false
    focusAfterUpdate({ action: 'open-save' })
  }

  function overwrite(dough: SavedDough) {
    appState.overwrite(dough.id)
    status = `Updated “${dough.name}” with the current inputs.`
    focusAfterUpdate({ action: 'overwrite', id: dough.id })
  }

  function load(dough: SavedDough) {
    appState.load(dough.id)
    status = `Loaded “${dough.name}”.`
    focusAfterUpdate({ action: 'load', id: dough.id })
  }

  async function startRename(dough: SavedDough) {
    confirmDeleteId = null
    renamingId = dough.id
    renameText = dough.name
    await tick()
    renameInput?.focus()
    renameInput?.select()
  }

  function submitRename(event: SubmitEvent, dough: SavedDough) {
    event.preventDefault()
    const name = renameText.trim()
    if (!name) return
    appState.rename(dough.id, name)
    renamingId = null
    status = `Renamed to “${name}”.`
    focusAfterUpdate({ action: 'rename', id: dough.id })
  }

  function cancelRename(dough: SavedDough) {
    renamingId = null
    focusAfterUpdate({ action: 'rename', id: dough.id })
  }

  function askDelete(dough: SavedDough) {
    renamingId = null
    confirmDeleteId = dough.id
    focusAfterUpdate({ action: 'confirm-delete', id: dough.id })
  }

  function cancelDelete(dough: SavedDough) {
    confirmDeleteId = null
    focusAfterUpdate({ action: 'delete', id: dough.id })
  }

  function confirmDelete(dough: SavedDough) {
    // The next dough in the list (or the one before it) gets the focus.
    const index = list.findIndex((d) => d.id === dough.id)
    const neighbour = list[index + 1] ?? list[index - 1]
    appState.remove(dough.id)
    confirmDeleteId = null
    status = `Deleted “${dough.name}”.`
    focusAfterUpdate(...(neighbour ? [{ action: 'load', id: neighbour.id }] : []), { action: 'open-save' })
  }
</script>

<section class="card" aria-labelledby="saved-title" data-testid="saved-doughs" bind:this={section}>
  <h2 id="saved-title" tabindex="-1" data-action="heading">Saved doughs</h2>

  {#if !appState.storageAvailable}
    <p class="notice" role="status" data-testid="storage-notice">
      <strong>Saving is off.</strong> This browser is not letting the page store data (storage is blocked or full),
      so changes you make now are lost when you close it.
    </p>
  {/if}

  {#if saving}
    <form class="save-form" onsubmit={submitSave}>
      <label for="save-name">Name</label>
      <input
        id="save-name"
        type="text"
        autocomplete="off"
        maxlength="80"
        bind:value={saveName}
        bind:this={saveInput}
        aria-describedby={canSave ? undefined : 'save-disabled'}
      />
      <div class="actions">
        <button type="submit" class="primary" disabled={!canSave}>Save</button>
        <button type="button" onclick={cancelSave}>Cancel</button>
      </div>
    </form>
  {:else}
    <button
      type="button"
      class="primary wide"
      disabled={!canSave}
      aria-describedby={canSave ? undefined : 'save-disabled'}
      data-action="open-save"
      onclick={openSave}>Save current dough</button
    >
  {/if}
  {#if !canSave}
    <p class="hint" id="save-disabled">Fix the highlighted inputs to save.</p>
  {/if}

  <p class="sr-only" role="status" aria-live="polite">{status}</p>

  {#if list.length === 0}
    <p class="empty" data-testid="saved-empty">No saved doughs yet. Save the current dough to find it here later.</p>
  {:else}
    <ul class="list" aria-label="Saved doughs, most recently used first">
      {#each list as dough (dough.id)}
        <li class="entry" data-testid="saved-entry" data-id={dough.id}>
          {#if renamingId === dough.id}
            <form class="rename-form" onsubmit={(e) => submitRename(e, dough)}>
              <label for="rename-{dough.id}">New name</label>
              <input
                id="rename-{dough.id}"
                type="text"
                autocomplete="off"
                maxlength="80"
                bind:value={renameText}
                bind:this={renameInput}
              />
              <div class="actions">
                <button type="submit" class="primary" disabled={!renameText.trim()}>Save name</button>
                <button type="button" onclick={() => cancelRename(dough)}>Cancel</button>
              </div>
            </form>
          {:else}
            <p class="name">{dough.name}</p>
            <p class="summary">{summarize(dough.inputs, locale)}</p>
            {#if confirmDeleteId === dough.id}
              <div class="confirm" role="group" aria-label="Confirm delete">
                <p>Delete “{dough.name}”? This cannot be undone.</p>
                <div class="actions">
                  <button type="button" class="danger" data-action="confirm-delete" onclick={() => confirmDelete(dough)}
                    >Delete</button
                  >
                  <button type="button" onclick={() => cancelDelete(dough)}>Cancel</button>
                </div>
              </div>
            {:else}
              <!-- The aria-labels start with the visible text and add the dough's name. -->
              <div class="actions">
                <button
                  type="button"
                  class="primary"
                  aria-label={`Load ${dough.name}`}
                  data-action="load"
                  onclick={() => load(dough)}>Load</button
                >
                <button
                  type="button"
                  disabled={!canSave}
                  aria-label={`Overwrite ${dough.name}`}
                  data-action="overwrite"
                  onclick={() => overwrite(dough)}>Overwrite</button
                >
                <button
                  type="button"
                  aria-label={`Rename ${dough.name}`}
                  data-action="rename"
                  onclick={() => startRename(dough)}>Rename</button
                >
                <button
                  type="button"
                  class="danger-outline"
                  aria-label={`Delete ${dough.name}`}
                  data-action="delete"
                  onclick={() => askDelete(dough)}>Delete</button
                >
              </div>
            {/if}
          {/if}
        </li>
      {/each}
    </ul>
  {/if}
</section>

<style>
  .notice {
    margin: 0 0 0.75rem;
    padding: 0.625rem 0.75rem;
    border-left: 4px solid var(--note-border);
    border-radius: var(--radius-sm);
    background: var(--note-bg);
    color: var(--note-text);
  }

  .save-form,
  .rename-form {
    display: grid;
    gap: 0.375rem;
  }

  label {
    font-weight: 600;
  }

  input {
    width: 100%;
    min-height: 2.75rem;
    padding: 0.375rem 0.625rem;
    border: 1px solid var(--border-strong);
    border-radius: var(--radius-sm);
    background: var(--surface);
    color: var(--text);
    font-size: 1.0625rem;
  }

  .wide {
    width: 100%;
  }

  .hint {
    margin: 0.375rem 0 0;
    color: var(--muted);
    font-size: 0.9375rem;
  }

  .empty {
    margin: 0.75rem 0 0;
    color: var(--muted);
  }

  .list {
    margin: 0.75rem 0 0;
    padding: 0;
    list-style: none;
  }

  .entry {
    padding: 0.75rem 0;
    border-top: 1px solid var(--border);
  }

  .name {
    margin: 0;
    font-size: 1.125rem;
    font-weight: 700;
    overflow-wrap: anywhere;
  }

  .summary {
    margin: 0.125rem 0 0.5rem;
    color: var(--muted);
  }

  /* Equal-width buttons: 2 × 2 on phones, one row of 4 on wider screens. */
  .actions {
    display: grid;
    grid-template-columns: repeat(auto-fit, minmax(6.5rem, 1fr));
    gap: 0.5rem;
    margin-top: 0.25rem;
  }

  .confirm p {
    margin: 0 0 0.25rem;
    font-weight: 600;
  }
</style>
