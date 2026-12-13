// Shared app state (Svelte 5 runes). Svelte module rules: a `$derived` cannot
// be exported directly and a reassigned `$state` cannot be exported, so the
// state lives in the fields of one class instance.

import { untrack } from 'svelte'
import {
  calculateDough,
  createDefaultInputs,
  setFieldValue,
  type DoughInputs,
  type DoughType,
  type NumberFieldKey,
} from './dough'
import {
  deleteSaved,
  getStorage,
  loadData,
  loadSaved,
  overwriteSaved,
  renameSaved,
  saveAsNew,
  saveData,
  sortByLastUsed,
  type SavedDough,
  type StorageLike,
} from './storage'

export class DoughState {
  inputs = $state<DoughInputs>(createDefaultInputs())
  saved = $state<SavedDough[]>([])
  /** False when localStorage is unavailable or a write failed. */
  storageAvailable = $state(true)

  result = $derived(calculateDough(this.inputs))
  savedByLastUsed = $derived(sortByLastUsed(this.saved))

  #storage: StorageLike | null

  constructor(storage: StorageLike | null = getStorage()) {
    this.#storage = storage
    const loaded = loadData(storage)
    this.inputs = loaded.current
    this.saved = loaded.saved
    this.storageAvailable = loaded.available
  }

  /** Writes the current inputs and saved doughs to storage. */
  persist(): void {
    const ok = saveData({ current: $state.snapshot(this.inputs), saved: $state.snapshot(this.saved) }, this.#storage)
    if (!ok && this.storageAvailable) this.storageAvailable = false
  }

  /**
   * Autosaves the inputs (and saved list) on every change. Call during
   * component init (App.svelte): `$effect` only works there.
   */
  startAutosave(): void {
    $effect(() => {
      // Reading the snapshots subscribes the effect to every field.
      $state.snapshot(this.inputs)
      $state.snapshot(this.saved)
      untrack(() => this.persist())
    })
  }

  setDoughType(type: DoughType): void {
    this.inputs.doughType = type
  }

  setField(key: NumberFieldKey, value: number | null): void {
    setFieldValue(this.inputs, key, value)
  }

  /** Resets the current inputs to the defaults; saved doughs are kept. */
  reset(): void {
    this.inputs = createDefaultInputs()
    this.persist()
  }

  get canSave(): boolean {
    return this.result.valid
  }

  /** A "last used" time that is always newer than every saved entry (keeps the order stable). */
  #now(): number {
    return Math.max(Date.now(), ...this.saved.map((d) => d.lastUsed + 1))
  }

  /** Saves the current inputs under a name; returns the new entry's id. */
  saveAs(name: string): string | null {
    if (!this.canSave) return null
    const { list, entry } = saveAsNew($state.snapshot(this.saved), name, $state.snapshot(this.inputs), this.#now())
    this.saved = list
    this.persist()
    return entry.id
  }

  overwrite(id: string): void {
    if (!this.canSave) return
    this.saved = overwriteSaved($state.snapshot(this.saved), id, $state.snapshot(this.inputs), this.#now())
    this.persist()
  }

  rename(id: string, name: string): void {
    this.saved = renameSaved($state.snapshot(this.saved), id, name)
    this.persist()
  }

  remove(id: string): void {
    this.saved = deleteSaved($state.snapshot(this.saved), id)
    this.persist()
  }

  /** Loads a saved dough into the form exactly as saved and updates its last-used time. */
  load(id: string): void {
    const loaded = loadSaved($state.snapshot(this.saved), id, this.#now())
    if (!loaded) return
    this.saved = loaded.list
    this.inputs = loaded.inputs
    this.persist()
  }
}

/** The app-wide state instance. */
export const doughState = new DoughState()
