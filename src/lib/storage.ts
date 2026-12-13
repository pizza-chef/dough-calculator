// localStorage persistence and saved-dough operations. Plain TypeScript (no
// runes). Everything here is defensive: corrupt or unknown data falls back to
// defaults and storage errors never throw out of this module.

import {
  DEFAULT_INPUTS,
  DOUGH_TYPES,
  DOUGH_TYPE_LABELS,
  PREFERMENT_DEFAULTS,
  createDefaultInputs,
  formatNumber,
  isPreferment,
  type DoughInputs,
  type DoughType,
  type PrefermentSettings,
  type PrefermentType,
} from './dough'

export const STORAGE_KEY = 'dough-calculator:v1'
export const STORAGE_VERSION = 1

export interface SavedDough {
  id: string
  name: string
  inputs: DoughInputs
  /** Last used time, ms since the epoch. */
  lastUsed: number
}

export interface StoredData {
  current: DoughInputs
  saved: SavedDough[]
}

export interface LoadResult extends StoredData {
  /** False when localStorage is missing or throws. */
  available: boolean
}

/** The subset of the Web Storage API used here (easy to fake in tests). */
export type StorageLike = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>

/**
 * Returns window.localStorage if it is present and writable, otherwise null
 * (for example private mode, disabled storage or a full quota).
 */
export function getStorage(): StorageLike | null {
  try {
    const storage = globalThis.localStorage
    if (!storage) return null
    const probe = `${STORAGE_KEY}:probe`
    storage.setItem(probe, '1')
    storage.removeItem(probe)
    return storage
  } catch {
    return null
  }
}

// ---------------------------------------------------------------------------
// Schema checks

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteOr(value: unknown, fallback: number | null): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

const NUMBER_KEYS = [
  'balls',
  'ballWeight',
  'residuePct',
  'hydrationPct',
  'wholeWheatPct',
  'saltPct',
  'yeastPct',
  'oilPct',
  'sugarPct',
  'maltPct',
  'finalYeastPct',
] as const

function sanitizePreferment(raw: unknown, type: PrefermentType): PrefermentSettings {
  const defaults = PREFERMENT_DEFAULTS[type]
  const source = isRecord(raw) ? raw : {}
  return {
    prefermentPct: finiteOr(source.prefermentPct, defaults.prefermentPct),
    prefermentYeastPct: finiteOr(source.prefermentYeastPct, defaults.prefermentYeastPct),
  }
}

/**
 * Builds valid inputs from unknown data: every field that is missing or has
 * the wrong type takes its default. Values themselves are kept as saved (an
 * out-of-range number is restored and then shown with its error).
 */
export function sanitizeInputs(raw: unknown): DoughInputs {
  const source = isRecord(raw) ? raw : {}
  const inputs = createDefaultInputs()
  inputs.doughType = DOUGH_TYPES.includes(source.doughType as DoughType)
    ? (source.doughType as DoughType)
    : DEFAULT_INPUTS.doughType
  for (const key of NUMBER_KEYS) {
    inputs[key] = finiteOr(source[key], DEFAULT_INPUTS[key])
  }
  inputs.poolish = sanitizePreferment(source.poolish, 'poolish')
  inputs.biga = sanitizePreferment(source.biga, 'biga')
  return inputs
}

/** Returns a valid saved entry, or null if the entry is unusable. */
export function sanitizeSavedDough(raw: unknown): SavedDough | null {
  if (!isRecord(raw)) return null
  const { id, name, inputs, lastUsed } = raw
  if (typeof id !== 'string' || id === '') return null
  if (typeof name !== 'string' || name.trim() === '') return null
  if (!isRecord(inputs)) return null
  if (typeof lastUsed !== 'number' || !Number.isFinite(lastUsed)) return null
  return { id, name: name.trim(), inputs: sanitizeInputs(inputs), lastUsed }
}

/** Parses the stored JSON; anything unusable falls back to defaults. */
export function parseStoredData(json: string | null): StoredData {
  const fallback: StoredData = { current: createDefaultInputs(), saved: [] }
  if (json === null) return fallback
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    return fallback
  }
  if (!isRecord(raw) || raw.version !== STORAGE_VERSION) return fallback
  const saved: SavedDough[] = []
  const seen = new Set<string>()
  if (Array.isArray(raw.saved)) {
    for (const entry of raw.saved) {
      const dough = sanitizeSavedDough(entry)
      if (dough && !seen.has(dough.id)) {
        seen.add(dough.id)
        saved.push(dough)
      }
    }
  }
  return { current: sanitizeInputs(raw.current), saved }
}

// ---------------------------------------------------------------------------
// Load / save

export function loadData(storage: StorageLike | null = getStorage()): LoadResult {
  if (!storage) return { ...parseStoredData(null), available: false }
  try {
    return { ...parseStoredData(storage.getItem(STORAGE_KEY)), available: true }
  } catch {
    return { ...parseStoredData(null), available: false }
  }
}

/** Saves everything; returns false (and never throws) if storage fails. */
export function saveData(data: StoredData, storage: StorageLike | null = getStorage()): boolean {
  if (!storage) return false
  try {
    storage.setItem(
      STORAGE_KEY,
      JSON.stringify({ version: STORAGE_VERSION, current: data.current, saved: data.saved }),
    )
    return true
  } catch {
    return false
  }
}

// ---------------------------------------------------------------------------
// Saved doughs (pure functions on plain arrays; they never mutate their input)

/** A deep, plain copy of inputs (works for plain objects and state snapshots). */
export function cloneInputs(inputs: DoughInputs): DoughInputs {
  return { ...inputs, poolish: { ...inputs.poolish }, biga: { ...inputs.biga } }
}

export function newId(): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  } catch {
    // fall through
  }
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`
}

export function saveAsNew(
  list: readonly SavedDough[],
  name: string,
  inputs: DoughInputs,
  now: number = Date.now(),
  id: string = newId(),
): { list: SavedDough[]; entry: SavedDough } {
  const entry: SavedDough = { id, name: name.trim() || summarize(inputs), inputs: cloneInputs(inputs), lastUsed: now }
  return { list: [...list, entry], entry }
}

export function overwriteSaved(
  list: readonly SavedDough[],
  id: string,
  inputs: DoughInputs,
  now: number = Date.now(),
): SavedDough[] {
  return list.map((d) => (d.id === id ? { ...d, inputs: cloneInputs(inputs), lastUsed: now } : d))
}

export function renameSaved(list: readonly SavedDough[], id: string, name: string): SavedDough[] {
  const trimmed = name.trim()
  if (!trimmed) return [...list]
  return list.map((d) => (d.id === id ? { ...d, name: trimmed } : d))
}

export function deleteSaved(list: readonly SavedDough[], id: string): SavedDough[] {
  return list.filter((d) => d.id !== id)
}

/** Loads a saved dough: returns a copy of its inputs and the list with "last used" updated. */
export function loadSaved(
  list: readonly SavedDough[],
  id: string,
  now: number = Date.now(),
): { list: SavedDough[]; inputs: DoughInputs } | null {
  const entry = list.find((d) => d.id === id)
  if (!entry) return null
  return {
    list: list.map((d) => (d.id === id ? { ...d, lastUsed: now } : d)),
    inputs: cloneInputs(entry.inputs),
  }
}

/** Sorted by last used, newest first. */
export function sortByLastUsed(list: readonly SavedDough[]): SavedDough[] {
  return [...list].sort((a, b) => b.lastUsed - a.lastUsed || a.name.localeCompare(b.name))
}

function pct(value: number | null, locale: string): string {
  return value === null ? '—' : `${formatNumber(value, locale)}%`
}

/** One-line summary, e.g. `Direct · 65% · 4 × 250 g` or `Biga 50% · 65% · 4 × 250 g`. */
export function summarize(inputs: DoughInputs, locale = 'en'): string {
  const type = inputs.doughType
  const head = isPreferment(type)
    ? `${DOUGH_TYPE_LABELS[type]} ${pct(inputs[type].prefermentPct, locale)}`
    : DOUGH_TYPE_LABELS[type]
  const balls = inputs.balls === null ? '—' : formatNumber(inputs.balls, locale)
  const weight = inputs.ballWeight === null ? '—' : formatNumber(inputs.ballWeight, locale)
  return `${head} · ${pct(inputs.hydrationPct, locale)} · ${balls} × ${weight} g`
}
