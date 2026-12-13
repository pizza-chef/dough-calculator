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
    state.overwrite(id)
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

    const full = new DoughState(new FullStorage())
    expect(full.storageAvailable).toBe(true)
    full.setField('hydrationPct', 70)
    full.persist()
    expect(full.storageAvailable).toBe(false)
    expect(full.result.valid).toBe(true)
  })
})
