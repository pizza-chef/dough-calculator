import { afterEach, describe, expect, test, vi } from 'vitest'
import { createDefaultInputs, type DoughInputs } from './dough'
import {
  STORAGE_KEY,
  deleteSaved,
  getStorage,
  loadData,
  loadSaved,
  overwriteSaved,
  parseStoredData,
  readStoredData,
  renameSaved,
  saveAsNew,
  saveData,
  sortByLastUsed,
  summarize,
  type SavedDough,
} from './storage'
import { FullStorage, MemoryStorage, ThrowingStorage } from '../test/memory-storage'

function inputs(overrides: Partial<DoughInputs> = {}): DoughInputs {
  return { ...createDefaultInputs(), ...overrides }
}

function entry(id: string, lastUsed: number, overrides: Partial<DoughInputs> = {}): SavedDough {
  return { id, name: `Dough ${id}`, inputs: inputs(overrides), lastUsed }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('current inputs', () => {
  test('FR-14 round-trip save and load of the current inputs', () => {
    const storage = new MemoryStorage()
    const current = inputs({
      doughType: 'biga',
      balls: 6,
      ballWeight: 280,
      residuePct: 2.5,
      hydrationPct: 68,
      wholeWheatPct: 15,
      saltPct: 3,
      yeastPct: 0.2,
      oilPct: 2,
      sugarPct: 1,
      maltPct: 0.3,
      finalYeastPct: 0.05,
      poolish: { prefermentPct: 40, prefermentYeastPct: 0.15 },
      biga: { prefermentPct: 70, prefermentYeastPct: 0.5 },
    })
    const saved = [entry('a', 1)]
    expect(saveData({ current, saved }, storage)).toBe(true)
    expect(storage.getItem(STORAGE_KEY)).toContain('"version":1')
    const loaded = loadData(storage)
    expect(loaded.available).toBe(true)
    expect(loaded.current).toEqual(current)
    expect(loaded.saved).toEqual(saved)
  })

  test('FR-14 empty storage gives the defaults', () => {
    const loaded = loadData(new MemoryStorage())
    expect(loaded).toEqual({ current: createDefaultInputs(), saved: [], available: true })
  })

  test('FR-14 FR-16 out-of-range numbers are restored as saved (and shown with their error), not replaced', () => {
    const storage = new MemoryStorage()
    saveData({ current: inputs({ hydrationPct: 120 }), saved: [] }, storage)
    expect(loadData(storage).current.hydrationPct).toBe(120)
  })
})

describe('corrupt and unknown data', () => {
  test('FR-16 corrupt JSON falls back to defaults without throwing', () => {
    for (const json of ['{not json', '', 'null', '42', '"text"', '[]', '{"version":1,"current":"x","saved":"y"}']) {
      expect(() => parseStoredData(json)).not.toThrow()
      const data = parseStoredData(json)
      expect(data.current, json).toEqual(createDefaultInputs())
      expect(data.saved, json).toEqual([])
    }
  })

  test('FR-16 a wrong or missing version falls back to defaults', () => {
    const good = { current: inputs({ hydrationPct: 70 }), saved: [entry('a', 1)] }
    expect(parseStoredData(JSON.stringify({ version: 2, ...good }))).toEqual({ current: createDefaultInputs(), saved: [] })
    expect(parseStoredData(JSON.stringify(good))).toEqual({ current: createDefaultInputs(), saved: [] })
    expect(parseStoredData(JSON.stringify({ version: 1, ...good })).current.hydrationPct).toBe(70)
  })

  test('FR-16 missing or invalid fields take their default, valid fields are kept', () => {
    const data = parseStoredData(
      JSON.stringify({
        version: 1,
        current: {
          doughType: 'sourdough',
          balls: '6',
          ballWeight: 300,
          hydrationPct: null,
          saltPct: 3.1,
          poolish: { prefermentPct: 45 },
          biga: 'nope',
        },
      }),
    )
    const expected = createDefaultInputs()
    expected.ballWeight = 300
    expected.saltPct = 3.1
    expected.poolish.prefermentPct = 45
    expect(data.current).toEqual(expected)
    expect(data.saved).toEqual([])
  })

  test('FR-16 one invalid saved entry is dropped and the others are kept', () => {
    const a = entry('a', 3, { hydrationPct: 70 })
    const c = entry('c', 1, { doughType: 'poolish' })
    const data = parseStoredData(
      JSON.stringify({
        version: 1,
        current: inputs(),
        saved: [
          a,
          { id: 'b', name: 'Bad: no inputs', lastUsed: 2 },
          { id: 'x', name: '', inputs: inputs(), lastUsed: 2 },
          { id: 'y', name: 'Bad time', inputs: inputs(), lastUsed: 'yesterday' },
          null,
          'junk',
          c,
          { ...a, name: 'Duplicate id' },
        ],
      }),
    )
    expect(data.saved).toEqual([a, c])
  })

  test('FR-16 a saved entry from older data with missing fields gets defaults for those fields only', () => {
    const data = parseStoredData(
      JSON.stringify({
        version: 1,
        current: inputs(),
        saved: [{ id: 'old', name: 'Old', lastUsed: 5, inputs: { doughType: 'biga', hydrationPct: 62, biga: { prefermentPct: 80 } } }],
      }),
    )
    const expected = createDefaultInputs()
    expected.doughType = 'biga'
    expected.hydrationPct = 62
    expected.biga.prefermentPct = 80
    expect(data.saved).toEqual([{ id: 'old', name: 'Old', lastUsed: 5, inputs: expected }])
  })
})

describe('unavailable storage', () => {
  test('FR-16 storage that throws does not crash and reports unavailable', () => {
    const throwing = new ThrowingStorage()
    expect(() => loadData(throwing)).not.toThrow()
    expect(loadData(throwing)).toEqual({ current: createDefaultInputs(), saved: [], available: false })
    expect(saveData({ current: inputs(), saved: [] }, throwing)).toBe(false)
  })

  test('FR-16 a full quota makes saving report failure without throwing', () => {
    const full = new FullStorage()
    expect(() => saveData({ current: inputs(), saved: [] }, full)).not.toThrow()
    expect(saveData({ current: inputs(), saved: [] }, full)).toBe(false)
  })

  test('FR-16 a full quota at startup still loads the stored data, read-only (available: false)', () => {
    const current = inputs()
    current.hydrationPct = 70
    const saved = [{ id: 'kept', name: 'Kept dough', lastUsed: 3, inputs: inputs() }]
    const full = new FullStorage({ [STORAGE_KEY]: JSON.stringify({ version: 1, current, saved }) })
    const loaded = loadData(full)
    expect(loaded.available).toBe(false)
    expect(loaded.current.hydrationPct).toBe(70)
    expect(loaded.saved).toEqual(saved)
    // Nothing was written or removed.
    expect([...full.data.keys()]).toEqual([STORAGE_KEY])
  })

  test('FR-16 no storage at all reports unavailable', () => {
    expect(loadData(null).available).toBe(false)
    expect(saveData({ current: inputs(), saved: [] }, null)).toBe(false)
  })

  test('FR-16 getStorage returns null only when localStorage cannot be read', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('disabled', 'SecurityError')
    })
    expect(getStorage()).toBeNull()
    vi.restoreAllMocks()
    expect(getStorage()).not.toBeNull()
  })

  test('FR-16 a full localStorage is still returned so stored doughs can be read (writes are probed by loadData)', () => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, current: {}, saved: [] }))
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('quota', 'QuotaExceededError')
    })
    const storage = getStorage()
    expect(storage).not.toBeNull()
    expect(loadData(storage).available).toBe(false)
    vi.restoreAllMocks()
    expect(loadData(getStorage()).available).toBe(true)
    localStorage.clear()
  })

  test('FR-15 FR-16 readStoredData reads the latest stored data, or null when storage cannot be read', () => {
    const storage = new MemoryStorage()
    expect(readStoredData(storage)).toEqual({ current: createDefaultInputs(), saved: [] })
    const saved = [{ id: 'x', name: 'X', lastUsed: 1, inputs: inputs() }]
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, current: inputs(), saved }))
    expect(readStoredData(storage)!.saved).toEqual(saved)
    expect(readStoredData(new ThrowingStorage())).toBeNull()
    expect(readStoredData(null)).toBeNull()
  })
})

describe('saved doughs', () => {
  test('FR-15 create, rename, overwrite and delete; the input list is never mutated', () => {
    const empty: SavedDough[] = []
    const first = saveAsNew(empty, '  Friday pizza ', inputs(), 100, 'id-1')
    expect(empty).toEqual([])
    expect(first.entry).toEqual({ id: 'id-1', name: 'Friday pizza', inputs: inputs(), lastUsed: 100 })
    expect(first.list).toEqual([first.entry])

    const second = saveAsNew(first.list, '', inputs({ doughType: 'biga' }), 200, 'id-2')
    expect(second.entry.name).toBe('Biga 50% · 65% · 4 × 250 g')
    expect(second.list.map((d) => d.id)).toEqual(['id-1', 'id-2'])

    const renamed = renameSaved(second.list, 'id-1', 'Neapolitan')
    expect(renamed.find((d) => d.id === 'id-1')!.name).toBe('Neapolitan')
    expect(renamed.find((d) => d.id === 'id-1')!.lastUsed).toBe(100)
    expect(second.list.find((d) => d.id === 'id-1')!.name).toBe('Friday pizza')
    expect(renameSaved(renamed, 'id-1', '   ')).toEqual(renamed)

    const changed = inputs({ hydrationPct: 72 })
    const overwritten = overwriteSaved(renamed, 'id-1', changed, 300)
    const one = overwritten.find((d) => d.id === 'id-1')!
    expect(one.inputs.hydrationPct).toBe(72)
    expect(one.name).toBe('Neapolitan')
    expect(one.lastUsed).toBe(300)
    changed.hydrationPct = 99
    expect(one.inputs.hydrationPct).toBe(72)

    const deleted = deleteSaved(overwritten, 'id-1')
    expect(deleted.map((d) => d.id)).toEqual(['id-2'])
    expect(overwritten).toHaveLength(2)
  })

  test('FR-15 sort by last used, newest first; loading updates last used', () => {
    const list = [entry('a', 100), entry('b', 300), entry('c', 200)]
    expect(sortByLastUsed(list).map((d) => d.id)).toEqual(['b', 'c', 'a'])
    expect(list.map((d) => d.id)).toEqual(['a', 'b', 'c'])

    const loaded = loadSaved(list, 'a', 400)!
    expect(loaded.inputs).toEqual(list[0].inputs)
    expect(loaded.inputs).not.toBe(list[0].inputs)
    expect(loaded.list.find((d) => d.id === 'a')!.lastUsed).toBe(400)
    expect(sortByLastUsed(loaded.list).map((d) => d.id)).toEqual(['a', 'b', 'c'])
    expect(loadSaved(list, 'missing')).toBeNull()
  })
})

describe('summary line', () => {
  test('FR-15 summary line format', () => {
    expect(summarize(inputs())).toBe('Direct · 65% · 4 × 250 g')
    expect(summarize(inputs({ doughType: 'biga' }))).toBe('Biga 50% · 65% · 4 × 250 g')
    expect(summarize(inputs({ doughType: 'poolish', hydrationPct: 70, balls: 6, ballWeight: 280 }))).toBe(
      'Poolish 30% · 70% · 6 × 280 g',
    )
    expect(summarize(inputs({ hydrationPct: 62.5 }), 'nl')).toBe('Direct · 62,5% · 4 × 250 g')
  })
})
