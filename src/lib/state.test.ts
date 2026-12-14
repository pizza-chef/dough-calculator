import { describe, expect, test } from 'vitest'
import { createDefaultInputs, getFieldValue } from './dough'
import { DoughState } from './state.svelte'
import { STORAGE_KEY, loadData } from './storage'
import { FullStorage, MemoryStorage, ThrowingStorage } from '../test/memory-storage'

function fresh() {
  const storage = new MemoryStorage()
  return { storage, state: new DoughState(storage) }
}

describe('DoughState', () => {
  test('FR-02 FR-04 changing an input updates the result', () => {
    const { state } = fresh()
    expect(state.result.valid).toBe(true)
    const flour = state.result.totals!.flour
    const water = state.result.totals!.water
    state.setField('hydrationPct', 70)
    expect(state.result.totals!.water / state.result.totals!.flour).toBeCloseTo(0.7, 12)
    expect(state.result.totals!.water).not.toBeCloseTo(water, 2)
    state.setField('balls', 8)
    expect(state.result.totals!.total).toBe(2000)
    expect(state.result.totals!.flour).toBeGreaterThan(flour)
    state.setField('saltPct', null)
    expect(state.result.valid).toBe(false)
    expect(state.result.errors.saltPct).toEqual({ code: 'required' })
  })

  test('FR-01 FR-13 Poolish → Biga → Poolish shows each type’s own preferment values', () => {
    const { state } = fresh()
    state.setDoughType('poolish')
    state.setField('prefermentPct', 40)
    state.setField('prefermentYeastPct', 0.2)
    state.setField('hydrationPct', 70)
    state.setDoughType('biga')
    expect(getFieldValue(state.inputs, 'prefermentPct')).toBe(50)
    expect(getFieldValue(state.inputs, 'prefermentYeastPct')).toBe(0.4)
    expect(state.result.preferment!.prefermentPct).toBe(50)
    state.setField('prefermentPct', 80)
    state.setDoughType('poolish')
    expect(getFieldValue(state.inputs, 'prefermentPct')).toBe(40)
    expect(getFieldValue(state.inputs, 'prefermentYeastPct')).toBe(0.2)
    expect(state.result.preferment!.prefermentPct).toBe(40)
    expect(state.inputs.hydrationPct).toBe(70)
    state.setDoughType('biga')
    expect(getFieldValue(state.inputs, 'prefermentPct')).toBe(80)
  })

  test('FR-13 Poolish → Direct → Biga shows each type’s own values and keeps the shared fields', () => {
    const { state } = fresh()
    state.setDoughType('poolish')
    state.setField('prefermentPct', 25)
    state.setField('finalYeastPct', 0.05)
    state.setDoughType('direct')
    expect(state.result.preferment).toBeNull()
    expect(state.inputs.yeastPct).toBe(0.3)
    state.setField('saltPct', 3)
    state.setDoughType('biga')
    expect(getFieldValue(state.inputs, 'prefermentPct')).toBe(50)
    expect(getFieldValue(state.inputs, 'prefermentYeastPct')).toBe(0.4)
    expect(state.inputs.finalYeastPct).toBe(0.05)
    expect(state.inputs.saltPct).toBe(3)
    state.setDoughType('poolish')
    expect(getFieldValue(state.inputs, 'prefermentPct')).toBe(25)
  })

  test('FR-15 editing the form after saving does not change the saved entry', () => {
    const { state } = fresh()
    const id = state.saveAs('My dough')!
    expect(id).toBeTruthy()
    state.setField('hydrationPct', 75)
    state.setDoughType('poolish')
    state.setField('prefermentPct', 45)
    const saved = state.saved.find((d) => d.id === id)!
    expect(saved.inputs).toEqual(createDefaultInputs())
    // Overwrite copies the current values, and later edits again do not leak in.
    state.overwrite(id)
    state.setField('prefermentPct', 10)
    const after = state.saved.find((d) => d.id === id)!
    expect(after.inputs.hydrationPct).toBe(75)
    expect(after.inputs.poolish.prefermentPct).toBe(45)
  })

  test('FR-15 loading a saved dough sets every field exactly as saved and moves it to the top', () => {
    const { state } = fresh()
    state.setDoughType('biga')
    state.setField('prefermentPct', 65)
    state.setField('wholeWheatPct', 10)
    const bigaId = state.saveAs('Biga')!
    state.reset()
    const directId = state.saveAs('Direct')!
    expect(state.savedByLastUsed.map((d) => d.id)).toEqual([directId, bigaId])
    state.setField('balls', 9)
    state.load(bigaId)
    expect(state.inputs).toEqual(state.saved.find((d) => d.id === bigaId)!.inputs)
    expect(state.inputs.doughType).toBe('biga')
    expect(state.inputs.biga.prefermentPct).toBe(65)
    expect(state.inputs.balls).toBe(4)
    expect(state.savedByLastUsed.map((d) => d.id)).toEqual([bigaId, directId])
    // The loaded inputs are a copy: editing them does not change the entry.
    state.setField('wholeWheatPct', 30)
    expect(state.saved.find((d) => d.id === bigaId)!.inputs.wholeWheatPct).toBe(10)
  })

  test('FR-15 save and overwrite are refused while the inputs are invalid', () => {
    const { state } = fresh()
    const id = state.saveAs('ok')!
    state.setField('hydrationPct', 200)
    expect(state.canSave).toBe(false)
    expect(state.saveAs('bad')).toBeNull()
    expect(state.overwrite(id)).toBe(false)
    expect(state.saved).toHaveLength(1)
    expect(state.saved[0].inputs.hydrationPct).toBe(65)
  })

  test('FR-14 FR-15 changes are written to storage and a new state restores them', () => {
    const { storage, state } = fresh()
    state.setField('hydrationPct', 68)
    state.saveAs('Saved one')
    const raw = storage.getItem(STORAGE_KEY)!
    expect(JSON.parse(raw).version).toBe(1)
    const again = new DoughState(storage)
    expect(again.inputs.hydrationPct).toBe(68)
    expect(again.saved.map((d) => d.name)).toEqual(['Saved one'])
    expect(loadData(storage).saved).toHaveLength(1)
  })

  test('FR-17 reset restores the default inputs and keeps saved doughs', () => {
    const { storage, state } = fresh()
    state.setDoughType('biga')
    state.setField('hydrationPct', 72)
    state.saveAs('Keep me')
    state.reset()
    expect(state.inputs).toEqual(createDefaultInputs())
    expect(state.saved.map((d) => d.name)).toEqual(['Keep me'])
    expect(loadData(storage).current).toEqual(createDefaultInputs())
    expect(loadData(storage).saved).toHaveLength(1)
  })

  test('FR-16 unavailable storage: the state still works and reports saving is off', () => {
    const state = new DoughState(new ThrowingStorage())
    expect(state.storageAvailable).toBe(false)
    expect(state.result.valid).toBe(true)
    state.saveAs('In memory')
    expect(state.saved).toHaveLength(1)

    const nothing = new DoughState(null)
    expect(nothing.storageAvailable).toBe(false)
  })

  test('FR-16 a full quota at startup shows the stored doughs read-only with saving off', () => {
    const current = createDefaultInputs()
    current.hydrationPct = 70
    const kept = { id: 'kept', name: 'Kept dough', lastUsed: 3, inputs: createDefaultInputs() }
    const json = JSON.stringify({ version: 1, current, saved: [kept] })
    const full = new FullStorage({ [STORAGE_KEY]: json })
    const state = new DoughState(full)
    expect(state.storageAvailable).toBe(false)
    expect(state.inputs.hydrationPct).toBe(70)
    expect(state.saved.map((d) => d.name)).toEqual(['Kept dough'])
    // The app keeps working in memory; the stored data is left as it was.
    state.setField('hydrationPct', 68)
    state.saveAs('This visit only')
    state.persist()
    expect(state.result.valid).toBe(true)
    expect(state.saved.map((d) => d.name)).toEqual(['Kept dough', 'This visit only'])
    expect(full.getItem(STORAGE_KEY)).toBe(json)
  })

  test('FR-16 a write that fails mid-visit turns saving off and keeps the doughs in memory', () => {
    const storage = new FullStorage()
    storage.full = false
    const state = new DoughState(storage)
    expect(state.storageAvailable).toBe(true)
    state.saveAs('Stored')
    storage.full = true
    state.setField('hydrationPct', 70)
    state.persist()
    expect(state.storageAvailable).toBe(false)
    state.saveAs('Memory only')
    state.setField('hydrationPct', 71)
    state.persist()
    expect(state.saved.map((d) => d.name)).toEqual(['Stored', 'Memory only'])
    expect(loadData(storage).saved.map((d) => d.name)).toEqual(['Stored'])
  })
})

describe('DoughState in two tabs (one shared storage)', () => {
  const names = (list: readonly { name: string }[]) => list.map((d) => d.name)
  const storedNames = (storage: MemoryStorage) => names(loadData(storage).saved)

  test('FR-14 FR-15 changing inputs in an older tab keeps a dough saved in another tab', () => {
    const storage = new MemoryStorage()
    const tabA = new DoughState(storage)
    tabA.persist() // tab A was open first and has autosaved
    const tabB = new DoughState(storage)
    tabB.saveAs('Saved in tab B')
    expect(storedNames(storage)).toEqual(['Saved in tab B'])
    // Tab A never heard about it (no storage event yet) and autosaves an input change.
    tabA.setField('hydrationPct', 70)
    tabA.persist()
    expect(storedNames(storage)).toEqual(['Saved in tab B'])
    expect(loadData(storage).current.hydrationPct).toBe(70)
    expect(names(tabA.saved)).toEqual(['Saved in tab B'])
    // A brand-new tab sees it too.
    expect(names(new DoughState(storage).saved)).toEqual(['Saved in tab B'])
  })

  test('FR-15 save, rename, overwrite, delete and load in one tab keep the other tab’s doughs', () => {
    const storage = new MemoryStorage()
    const tabA = new DoughState(storage)
    const tabB = new DoughState(storage)
    const a1 = tabA.saveAs('A1')!
    const b1 = tabB.saveAs('B1')!
    // Tab A's list is stale (no event), but its next save merges with what is stored.
    tabA.saveAs('A2')
    expect(storedNames(storage)).toEqual(['A1', 'B1', 'A2'])
    expect(names(tabA.saved)).toEqual(['A1', 'B1', 'A2'])
    // Tab B renames A1 and deletes nothing of A's.
    tabB.rename(a1, 'A1 renamed')
    expect(storedNames(storage)).toEqual(['A1 renamed', 'B1', 'A2'])
    expect(names(tabB.saved)).toEqual(['A1 renamed', 'B1', 'A2'])
    // Tab A (stale again) overwrites B1 with its inputs and deletes A2.
    tabA.setField('hydrationPct', 72)
    tabA.overwrite(b1)
    const a2 = tabA.saved.find((d) => d.name === 'A2')!.id
    tabA.remove(a2)
    expect(storedNames(storage)).toEqual(['A1 renamed', 'B1'])
    expect(loadData(storage).saved.find((d) => d.id === b1)!.inputs.hydrationPct).toBe(72)
    // Tab B loads B1 as tab A overwrote it, and the stored list keeps A1 renamed.
    tabB.load(b1)
    expect(tabB.inputs.hydrationPct).toBe(72)
    expect(storedNames(storage)).toEqual(['A1 renamed', 'B1'])
    expect(tabB.savedByLastUsed[0].id).toBe(b1)
  })

  test('FR-15 a dough deleted in another tab is not brought back by an older tab', () => {
    const storage = new MemoryStorage()
    const tabA = new DoughState(storage)
    const gone = tabA.saveAs('Delete me')!
    const tabB = new DoughState(storage)
    tabB.remove(gone)
    tabA.setField('hydrationPct', 70)
    tabA.persist()
    tabA.saveAs('Later')
    expect(storedNames(storage)).toEqual(['Later'])
    // Loading or overwriting the deleted dough in the old tab does nothing but refresh the list.
    tabA.overwrite(gone)
    tabA.load(gone)
    expect(tabA.inputs.hydrationPct).toBe(70)
    expect(names(tabA.saved)).toEqual(['Later'])
    expect(storedNames(storage)).toEqual(['Later'])
  })

  test('FR-15 load, overwrite and rename return false for a dough deleted in another tab, and true when they happen', () => {
    const storage = new MemoryStorage()
    const tabA = new DoughState(storage)
    const keep = tabA.saveAs('Keep')!
    tabA.setField('hydrationPct', 70)
    const gone = tabA.saveAs('Deleted in tab B')!
    new DoughState(storage).remove(gone)
    // Tab A missed the storage event: it still lists the deleted dough.
    expect(names(tabA.saved)).toEqual(['Keep', 'Deleted in tab B'])
    tabA.setField('hydrationPct', 62)

    expect(tabA.load(gone)).toBe(false)
    expect(tabA.inputs.hydrationPct).toBe(62)
    // The list is refreshed from storage, so the deleted dough disappears.
    expect(names(tabA.saved)).toEqual(['Keep'])
    expect(tabA.overwrite(gone)).toBe(false)
    expect(tabA.rename(gone, 'New name')).toBe(false)
    expect(storedNames(storage)).toEqual(['Keep'])
    expect(loadData(storage).saved[0].inputs.hydrationPct).toBe(65)

    // A dough that still exists: each method does its work and returns true.
    expect(tabA.overwrite(keep)).toBe(true)
    expect(loadData(storage).saved[0].inputs.hydrationPct).toBe(62)
    expect(tabA.rename(keep, 'Kept')).toBe(true)
    expect(storedNames(storage)).toEqual(['Kept'])
    tabA.setField('hydrationPct', 66)
    expect(tabA.load(keep)).toBe(true)
    expect(tabA.inputs.hydrationPct).toBe(62)
  })

  test('FR-15 reloadSaved picks up another tab’s changes (used for storage events and when the tab is shown again)', () => {
    const storage = new MemoryStorage()
    const tabA = new DoughState(storage)
    const tabB = new DoughState(storage)
    tabB.saveAs('From tab B')
    expect(tabA.saved).toEqual([])
    tabA.reloadSaved()
    expect(names(tabA.saved)).toEqual(['From tab B'])
    // The inputs of each tab stay its own.
    tabB.setField('hydrationPct', 75)
    tabB.persist()
    tabA.reloadSaved()
    expect(tabA.inputs.hydrationPct).toBe(65)
  })
})
