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
  STORAGE_KEY,
  deleteSaved,
  getStorage,
  loadData,
  loadSaved,
  overwriteSaved,
  readStoredData,
  renameSaved,
  saveAsNew,
  saveData,
  sortByLastUsed,
  type SavedDough,
  type StorageLike,
} from './storage'

// Storage model: one key holds the current inputs and the saved list. The app
// can be open in several tabs that share that key, so every write takes the
// saved list from storage first (read-modify-write): input autosave never
// rewrites another tab's saved doughs, and save / overwrite / rename / delete /
// load change the latest stored list by id. When storage cannot be written
// (`storageAvailable` false) the in-memory list is the only copy and nothing
// is written.

export class DoughState {
  inputs = $state<DoughInputs>(createDefaultInputs())
  saved = $state<SavedDough[]>([])
  /** False when localStorage is unavailable, cannot be written (full) or a write failed. */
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

  /** Shows `list` as the saved doughs (only assigns when it changed, so the list does not re-render needlessly). */
  #showSaved(list: SavedDough[]): void {
    if (JSON.stringify(list) !== JSON.stringify($state.snapshot(this.saved))) this.saved = list
  }

  /**
   * The saved list to change: the latest stored list while storage works (so
   * doughs saved, renamed or deleted in another tab are kept), otherwise the
   * list in memory. Also shows that latest list.
   */
  #latestSaved(): SavedDough[] {
    if (this.storageAvailable) {
      const stored = readStoredData(this.#storage)
      if (stored) {
        this.#showSaved(stored.saved)
        return stored.saved
      }
    }
    return $state.snapshot(this.saved)
  }

  /** Writes the current inputs with `saved`; turns saving off if the write fails. */
  #write(saved: SavedDough[]): void {
    if (!this.storageAvailable) return
    if (!saveData({ current: $state.snapshot(this.inputs), saved }, this.#storage)) this.storageAvailable = false
  }

  /** Writes the current inputs to storage, keeping the latest stored saved list. */
  persist(): void {
    this.#write(this.#latestSaved())
  }

  /** Re-reads the saved list from storage (after another tab changed it). The inputs stay this tab's own. */
  reloadSaved(): void {
    if (this.storageAvailable) this.#latestSaved()
  }

  /**
   * Autosaves the inputs on every change. Call during component init
   * (App.svelte): `$effect` only works there.
   */
  startAutosave(): void {
    $effect(() => {
      // Reading the snapshot subscribes the effect to every input field.
      $state.snapshot(this.inputs)
      untrack(() => this.persist())
    })
  }

  /**
   * Keeps the saved list in step with other tabs: reloads it on their
   * `storage` events and whenever this tab is shown again (a frozen or
   * cached tab can miss events). Call during component init.
   */
  startSync(): void {
    $effect(() => {
      const onStorage = (event: StorageEvent) => {
        if (event.key === STORAGE_KEY || event.key === null) this.reloadSaved()
      }
      const onShow = () => {
        if (document.visibilityState !== 'hidden') this.reloadSaved()
      }
      window.addEventListener('storage', onStorage)
      window.addEventListener('pageshow', onShow)
      document.addEventListener('visibilitychange', onShow)
      return () => {
        window.removeEventListener('storage', onStorage)
        window.removeEventListener('pageshow', onShow)
        document.removeEventListener('visibilitychange', onShow)
      }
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

  /** A "last used" time that is always newer than every entry in `list` (keeps the order stable). */
  #now(list: readonly SavedDough[]): number {
    return Math.max(Date.now(), ...list.map((d) => d.lastUsed + 1))
  }

  /** Saves the current inputs under a name; returns the new entry's id. */
  saveAs(name: string): string | null {
    if (!this.canSave) return null
    const latest = this.#latestSaved()
    const { list, entry } = saveAsNew(latest, name, $state.snapshot(this.inputs), this.#now(latest))
    this.saved = list
    this.#write(list)
    return entry.id
  }

  // load, overwrite and rename return false when they did nothing: the dough
  // no longer exists (deleted in another tab, and this tab missed the storage
  // event; the list now shows the latest stored list), or for overwrite, the
  // inputs are invalid.

  /** Replaces a saved dough's inputs with the current ones; false if nothing changed. */
  overwrite(id: string): boolean {
    if (!this.canSave) return false
    const latest = this.#latestSaved()
    if (!latest.some((d) => d.id === id)) return false
    this.saved = overwriteSaved(latest, id, $state.snapshot(this.inputs), this.#now(latest))
    this.#write($state.snapshot(this.saved))
    return true
  }

  /** Renames a saved dough; false if it no longer exists. */
  rename(id: string, name: string): boolean {
    const latest = this.#latestSaved()
    if (!latest.some((d) => d.id === id)) return false
    this.saved = renameSaved(latest, id, name)
    this.#write($state.snapshot(this.saved))
    return true
  }

  remove(id: string): void {
    const latest = this.#latestSaved()
    this.saved = deleteSaved(latest, id)
    this.#write($state.snapshot(this.saved))
  }

  /** Loads a saved dough into the form exactly as saved and updates its last-used time; false if it no longer exists. */
  load(id: string): boolean {
    const latest = this.#latestSaved()
    const loaded = loadSaved(latest, id, this.#now(latest))
    if (!loaded) return false
    this.saved = loaded.list
    this.inputs = loaded.inputs
    this.#write(loaded.list)
    return true
  }
}

/** The app-wide state instance. */
export const doughState = new DoughState()
