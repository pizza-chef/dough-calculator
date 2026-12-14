import { fireEvent, render, screen, within } from '@testing-library/svelte'
import { tick } from 'svelte'
import { beforeEach, describe, expect, test } from 'vitest'
import App from './App.svelte'
import { DoughState } from './lib/state.svelte'
import { STORAGE_KEY, type StorageLike } from './lib/storage'
import { MemoryStorage } from './test/memory-storage'

function renderApp(storage: StorageLike = new MemoryStorage()) {
  const appState = new DoughState(storage)
  // No locale prop: the app uses navigator.language (jsdom reports en-US).
  const view = render(App, { props: { appState } })
  return { appState, storage, ...view }
}

const input = (label: RegExp) => screen.getByLabelText(label) as HTMLInputElement

async function setField(label: RegExp, value: string) {
  const el = input(label)
  await fireEvent.input(el, { target: { value } })
  await fireEvent.blur(el)
}

async function chooseType(name: 'Direct' | 'Poolish' | 'Biga') {
  await fireEvent.click(screen.getByRole('radio', { name }))
}

/** Text of a result row, e.g. row('totals-card', 'water') → "387 g". */
function row(card: string, key: string): string | null {
  const dd = screen.getByTestId(card).querySelector(`[data-row="${key}"] dd`)
  return dd ? dd.textContent!.replace(/ /g, ' ').trim() : null
}

beforeEach(() => {
  localStorage.clear()
})

describe('App', () => {
  test('smoke: renders the app heading', () => {
    renderApp()
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Dough Calculator')
    expect(navigator.language).toBe('en-US')
  })

  test('FR-01 FR-08 FR-09 switching the dough type shows and hides the Preferment section and cards', async () => {
    renderApp()
    expect(screen.queryByTestId('preferment-inputs')).toBeNull()
    expect(screen.queryByTestId('preferment-card')).toBeNull()
    expect(screen.queryByTestId('final-mix-card')).toBeNull()
    expect(screen.queryByLabelText(/^Final-mix yeast/)).toBeNull()
    expect(input(/^Yeast \(IDY\)/)).toBeTruthy()

    await chooseType('Poolish')
    expect(screen.getByTestId('preferment-inputs')).toBeTruthy()
    expect(screen.getByTestId('preferment-hydration').textContent).toBe('100%')
    expect(within(screen.getByTestId('preferment-card')).getByRole('heading').textContent).toBe('Poolish')
    expect(screen.getByTestId('final-mix-card')).toBeTruthy()
    expect(screen.queryByLabelText(/^Yeast \(IDY\)/)).toBeNull()
    expect(input(/^Final-mix yeast/)).toBeTruthy()

    await chooseType('Biga')
    expect(screen.getByTestId('preferment-hydration').textContent).toBe('55%')
    expect(within(screen.getByTestId('preferment-card')).getByRole('heading').textContent).toBe('Biga')

    await chooseType('Direct')
    expect(screen.queryByTestId('preferment-inputs')).toBeNull()
    expect(screen.queryByTestId('preferment-card')).toBeNull()
    expect(screen.queryByTestId('final-mix-card')).toBeNull()
  })

  test('FR-01 FR-02 FR-04 FR-06 FR-11 worked example 1 shows its displayed values', async () => {
    renderApp()
    await setField(/^Number of dough balls/, '4')
    await setField(/^Dough ball weight/, '250')
    await setField(/^Hydration/, '65')
    await setField(/^Salt/, '2.8')
    await setField(/^Yeast \(IDY\)/, '0.3')
    expect(row('totals-card', 'flour')).toBe('595 g')
    expect(row('totals-card', 'water')).toBe('387 g')
    expect(row('totals-card', 'salt')).toBe('16.7 g')
    expect(row('totals-card', 'yeast')).toBe('1.78 g')
    expect(row('totals-card', 'total')).toBe('1000 g')
    expect(row('totals-card', 'oil')).toBeNull()
    expect(row('totals-card', 'white-flour')).toBeNull()
    const bar = screen.getByTestId('summary-bar')
    expect(bar.textContent).toContain('595 g')
    expect(bar.textContent).toContain('1.78 g')
  })

  test('FR-08 FR-11 worked example 2 (poolish 30%) shows its displayed values', async () => {
    renderApp()
    await chooseType('Poolish')
    await setField(/^Preferment flour/, '30')
    await setField(/^Preferment yeast/, '0.1')
    await setField(/^Final-mix yeast/, '0,05')
    expect(row('preferment-card', 'flour')).toBe('179 g')
    expect(row('preferment-card', 'water')).toBe('179 g')
    expect(row('preferment-card', 'yeast')).toBe('0.18 g')
    expect(row('final-mix-card', 'flour')).toBe('417 g')
    expect(row('final-mix-card', 'water')).toBe('208 g')
    expect(row('final-mix-card', 'salt')).toBe('16.7 g')
    expect(row('final-mix-card', 'yeast')).toBe('0.30 g')
    expect(row('final-mix-card', 'total')).toBe('1000 g')
    expect(row('totals-card', 'total')).toBe('1000 g')
  })

  test('FR-08 FR-12 poolish 100% at 65% hydration shows the max-% error and the results show —', async () => {
    renderApp()
    await chooseType('Poolish')
    await setField(/^Preferment flour/, '100')
    const field = input(/^Preferment flour/)
    const message = 'The poolish holds more water than the whole dough at 65% hydration. Use at most 65%.'
    const error = screen.getByText(message)
    expect(field.getAttribute('aria-describedby')!.split(' ')).toContain(error.id)
    expect(field.getAttribute('aria-invalid')).toBe('true')
    for (const card of ['totals-card', 'preferment-card', 'final-mix-card']) {
      expect(row(card, 'total'), card).toBe('—')
    }
    expect(row('totals-card', 'flour')).toBe('—')
    expect(screen.getByTestId('summary-bar').textContent).not.toMatch(/\d/)
    expect((screen.getByRole('button', { name: 'Save current dough' }) as HTMLButtonElement).disabled).toBe(true)
    // Using the suggested value fixes it.
    await setField(/^Preferment flour/, '65')
    expect(screen.queryByText(message)).toBeNull()
    expect(row('final-mix-card', 'water')).toBeNull() // exactly 0 → hidden
    expect(row('totals-card', 'total')).toBe('1000 g')
  })

  test('FR-12 an empty field shows an inline error and dashes', async () => {
    renderApp()
    await setField(/^Salt/, '')
    expect(screen.getByText('Enter a number.')).toBeTruthy()
    expect(row('totals-card', 'salt')).toBe('—')
  })

  test('FR-07 extras rows appear only when not 0', async () => {
    renderApp()
    expect(row('totals-card', 'oil')).toBeNull()
    await setField(/^Oil/, '2')
    expect(row('totals-card', 'oil')).not.toBeNull()
    expect(row('totals-card', 'sugar')).toBeNull()
    await setField(/^Oil/, '0')
    expect(row('totals-card', 'oil')).toBeNull()
  })

  test('FR-14 FR-19 a value typed with more than 3 decimals is saved as shown after leaving the field', async () => {
    const { storage, appState } = renderApp()
    await setField(/^Yeast \(IDY\)/, '0.3333')
    await tick()
    expect(input(/^Yeast \(IDY\)/).value).toBe('0.333')
    expect(appState.inputs.yeastPct).toBe(0.333)
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).current.yeastPct).toBe(0.333)
  })

  test('FR-14 the inputs are autosaved to localStorage on every change', async () => {
    const { storage } = renderApp()
    await setField(/^Hydration/, '71')
    await tick()
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!).current.hydrationPct).toBe(71)
  })

  test('FR-15 a saved dough is still listed after unmounting and rendering the app again', async () => {
    const first = renderApp(localStorage)
    await fireEvent.click(screen.getByRole('button', { name: 'Save current dough' }))
    const name = input(/^Name/)
    expect(name.value).toBe('Direct · 65% · 4 × 250 g')
    await fireEvent.input(name, { target: { value: 'Friday pizza' } })
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByText('Friday pizza', { selector: 'p.name' })).toBeTruthy()
    first.unmount()
    expect(screen.queryByText('Friday pizza', { selector: 'p.name' })).toBeNull()

    // A brand-new state instance reads it back from localStorage.
    renderApp(localStorage)
    const entry = screen.getByText('Friday pizza', { selector: 'p.name' }).closest('li')!
    expect(within(entry).getByText('Direct · 65% · 4 × 250 g')).toBeTruthy()
    expect(within(entry).getByRole('button', { name: 'Load Friday pizza' })).toBeTruthy()
  })

  test('FR-17 reset to defaults asks in the page, resets the inputs and keeps saved doughs', async () => {
    const { appState } = renderApp()
    await fireEvent.click(screen.getByRole('button', { name: 'Save current dough' }))
    await fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    await setField(/^Hydration/, '72')
    await chooseType('Biga')
    await fireEvent.click(screen.getByRole('button', { name: 'Reset to defaults' }))
    expect(screen.getByText(/Reset all inputs to the defaults\?/)).toBeTruthy()
    await fireEvent.click(screen.getByRole('button', { name: 'Reset inputs' }))
    expect(input(/^Hydration/).value).toBe('65')
    expect((screen.getByRole('radio', { name: 'Direct' }) as HTMLInputElement).checked).toBe(true)
    expect(appState.saved).toHaveLength(1)
    expect(screen.getAllByTestId('saved-entry')).toHaveLength(1)
  })

  test('FR-15 a dough saved in another tab appears after its storage event, and when the tab is shown again', async () => {
    const storage = new MemoryStorage()
    renderApp(storage)
    expect(screen.getByTestId('saved-empty')).toBeTruthy()
    const otherTab = new DoughState(storage)
    otherTab.saveAs('From the other tab')
    window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEY }))
    await tick()
    expect(screen.getByText('From the other tab', { selector: 'p.name' })).toBeTruthy()

    // Events for other keys are ignored; a missed event is caught up on visibilitychange / pageshow.
    otherTab.saveAs('Second')
    window.dispatchEvent(new StorageEvent('storage', { key: 'something-else' }))
    await tick()
    expect(screen.queryByText('Second', { selector: 'p.name' })).toBeNull()
    document.dispatchEvent(new Event('visibilitychange'))
    await tick()
    expect(screen.getByText('Second', { selector: 'p.name' })).toBeTruthy()
    otherTab.saveAs('Third')
    window.dispatchEvent(new Event('pageshow'))
    await tick()
    expect(screen.getByText('Third', { selector: 'p.name' })).toBeTruthy()
  })

  test('FR-14 FR-15 autosave in this tab keeps the doughs saved in another tab', async () => {
    const storage = new MemoryStorage()
    renderApp(storage)
    new DoughState(storage).saveAs('Other tab')
    await setField(/^Hydration/, '70')
    await tick()
    const stored = JSON.parse(storage.getItem(STORAGE_KEY)!)
    expect(stored.current.hydrationPct).toBe(70)
    expect(stored.saved.map((d: { name: string }) => d.name)).toEqual(['Other tab'])
  })

  test('FR-05 FR-10 a flour sub-row that would be 0.00 g is hidden (biga 90% with 20% whole wheat)', async () => {
    renderApp()
    await chooseType('Biga')
    await setField(/^Preferment flour/, '90')
    await setField(/^Whole wheat/, '20')
    // Final mix: the biga took all the white flour, so only whole wheat is left.
    expect(row('final-mix-card', 'flour')).toBe('59.5 g')
    expect(row('final-mix-card', 'white-flour')).toBeNull()
    expect(row('final-mix-card', 'whole-wheat')).toBe('59.5 g')
    // The totals and the biga still show both kinds.
    expect(row('totals-card', 'white-flour')).toBe('476 g')
    expect(row('preferment-card', 'white-flour')).toBe('476 g')
    expect(row('preferment-card', 'whole-wheat')).toBe('59.5 g')
    expect(screen.getByTestId('final-mix-card').textContent).not.toContain('0.00')
  })

  test('FR-05 FR-10 at 100% whole wheat no card shows a white flour row and the note says why', async () => {
    renderApp()
    await chooseType('Poolish')
    await setField(/^Whole wheat/, '100')
    for (const card of ['totals-card', 'preferment-card', 'final-mix-card']) {
      expect(row(card, 'white-flour'), card).toBeNull()
      expect(row(card, 'whole-wheat'), card).toBe(row(card, 'flour'))
      expect(screen.getByTestId(card).textContent, card).not.toContain('0.00')
    }
    expect(screen.getByTestId('note-prefermentUsesWholeWheat').textContent).toBe(
      'There is no white flour in this dough, so the poolish uses whole wheat flour only.',
    )
  })

  test('FR-07 FR-15 loading a saved dough with an extra opens "More ingredients" and shows its field', async () => {
    const storage = new MemoryStorage()
    const earlier = new DoughState(storage)
    earlier.setField('oilPct', 3)
    earlier.saveAs('Oily')
    earlier.reset()
    renderApp(storage)
    const details = document.querySelector('details.more') as HTMLDetailsElement
    expect(details.open).toBe(false)
    await fireEvent.click(screen.getByRole('button', { name: 'Load Oily' }))
    await tick()
    expect(details.open).toBe(true)
    expect(input(/^Oil/).value).toBe('3')
    expect(row('totals-card', 'oil')).not.toBeNull()
  })

  describe('saved doughs keep the keyboard focus', () => {
    const button = (name: string) => screen.getByRole('button', { name }) as HTMLButtonElement
    const focused = () => {
      const el = document.activeElement as HTMLElement | null
      if (!el || el === document.body) return '<body>'
      return el.getAttribute('aria-label') ?? el.textContent?.trim() ?? null
    }

    async function save(name: string) {
      await fireEvent.click(button('Save current dough'))
      await fireEvent.input(input(/^Name/), { target: { value: name } })
      await fireEvent.submit(input(/^Name/).closest('form')!)
      await tick()
    }

    test('FR-15 FR-21 after Save (Enter) and Cancel, focus returns to "Save current dough"', async () => {
      renderApp()
      await save('First')
      expect(focused()).toBe('Save current dough')
      await fireEvent.click(button('Save current dough'))
      await tick()
      expect(document.activeElement).toBe(input(/^Name/))
      await fireEvent.click(button('Cancel'))
      await tick()
      expect(focused()).toBe('Save current dough')
    })

    test('FR-15 FR-21 after Rename (save or cancel), focus returns to that dough’s Rename button', async () => {
      renderApp()
      await save('Old name')
      await fireEvent.click(button('Rename Old name'))
      await tick()
      await fireEvent.input(input(/^New name/), { target: { value: 'New name' } })
      await fireEvent.submit(input(/^New name/).closest('form')!)
      await tick()
      expect(focused()).toBe('Rename New name')
      await fireEvent.click(button('Rename New name'))
      await tick()
      await fireEvent.click(button('Cancel'))
      await tick()
      expect(focused()).toBe('Rename New name')
    })

    test('FR-15 FR-21 Delete: focus moves into the confirmation, back on Cancel, and to the next dough after deleting', async () => {
      const { appState } = renderApp()
      await save('A')
      await save('B')
      await save('C') // listed C, B, A
      await fireEvent.click(button('Delete B'))
      await tick()
      expect(focused()).toBe('Delete') // the confirm button
      await fireEvent.click(button('Cancel'))
      await tick()
      expect(focused()).toBe('Delete B')
      await fireEvent.click(button('Delete B'))
      await tick()
      await fireEvent.click(button('Delete'))
      await tick()
      expect(appState.saved.map((d) => d.name).sort()).toEqual(['A', 'C'])
      expect(focused()).toBe('Load A') // the next dough in the list
      // Deleting the last dough in the list moves to the one before it.
      await fireEvent.click(button('Delete A'))
      await tick()
      await fireEvent.click(button('Delete'))
      await tick()
      expect(focused()).toBe('Load C')
      // Deleting the only dough moves to "Save current dough", or to the heading while saving is disabled.
      await save('D')
      await setField(/^Hydration/, '200')
      await fireEvent.click(button('Delete C'))
      await tick()
      await fireEvent.click(button('Delete'))
      await tick()
      expect(focused()).toBe('Load D')
      await fireEvent.click(button('Delete D'))
      await tick()
      await fireEvent.click(button('Delete'))
      await tick()
      expect(button('Save current dough').disabled).toBe(true)
      expect(document.activeElement).toBe(screen.getByRole('heading', { name: 'Saved doughs' }))
      await setField(/^Hydration/, '65')
      await save('E')
      await fireEvent.click(button('Delete E'))
      await tick()
      await fireEvent.click(button('Delete'))
      await tick()
      expect(focused()).toBe('Save current dough')
    })

    test('FR-15 FR-21 Load and Overwrite keep the focus on the pressed button when the dough moves to the top', async () => {
      renderApp()
      await save('Older')
      await save('Newer')
      button('Load Older').focus()
      await fireEvent.click(button('Load Older'))
      await tick()
      expect(screen.getAllByTestId('saved-entry')[0].textContent).toContain('Older')
      expect(focused()).toBe('Load Older')
      button('Overwrite Newer').focus()
      await fireEvent.click(button('Overwrite Newer'))
      await tick()
      expect(screen.getAllByTestId('saved-entry')[0].textContent).toContain('Newer')
      expect(focused()).toBe('Overwrite Newer')
    })

    test('FR-15 FR-21 Load, Overwrite or Rename of a dough deleted in another tab (missed event) says so and refreshes the list', async () => {
      const { appState, storage } = renderApp()
      const status = () => within(screen.getByTestId('saved-doughs')).getByRole('status').textContent
      const names = () => screen.getAllByTestId('saved-entry').map((li) => li.querySelector('p.name')!.textContent)
      // The other tab deletes it; this tab gets no storage event.
      const deleteInOtherTab = (name: string) =>
        new DoughState(storage).remove(appState.saved.find((d) => d.name === name)!.id)
      const removed = 'That dough was removed in another tab.'

      await save('Keep')
      await setField(/^Hydration/, '70')
      await save('Gone') // listed Gone, Keep
      await setField(/^Hydration/, '62')

      // Load: nothing is loaded, the list is refreshed and focus goes to the next dough.
      deleteInOtherTab('Gone')
      expect(names()).toEqual(['Gone', 'Keep'])
      await fireEvent.click(button('Load Gone'))
      await tick()
      expect(status()).toBe(removed)
      expect(names()).toEqual(['Keep'])
      expect(input(/^Hydration/).value).toBe('62')
      expect(focused()).toBe('Load Keep')

      // Overwrite: nothing is written.
      await save('Gone')
      deleteInOtherTab('Gone')
      await fireEvent.click(button('Overwrite Gone'))
      await tick()
      expect(status()).toBe(removed)
      expect(names()).toEqual(['Keep'])
      expect(appState.saved.map((d) => d.name)).toEqual(['Keep'])
      expect(focused()).toBe('Overwrite Keep')

      // Rename (deleted while the rename form was open): the form closes.
      await save('Gone')
      await fireEvent.click(button('Rename Gone'))
      await tick()
      deleteInOtherTab('Gone')
      await fireEvent.input(input(/^New name/), { target: { value: 'Renamed' } })
      await fireEvent.submit(input(/^New name/).closest('form')!)
      await tick()
      expect(status()).toBe(removed)
      expect(names()).toEqual(['Keep'])
      expect(screen.queryByLabelText(/^New name/)).toBeNull()
      expect(focused()).toBe('Rename Keep')

      // The same message twice in a row is announced again: the live region is cleared first.
      await save('Gone')
      await save('Gone too')
      deleteInOtherTab('Gone')
      await fireEvent.click(button('Load Gone'))
      await tick()
      expect(status()).toBe(removed)
      expect(names()).toEqual(['Gone too', 'Keep'])
      deleteInOtherTab('Gone too')
      const region = within(screen.getByTestId('saved-doughs')).getByRole('status')
      const before: (string | null)[] = []
      const observer = new MutationObserver((records) => before.push(...records.map((r) => r.oldValue)))
      observer.observe(region, { characterData: true, characterDataOldValue: true, childList: true, subtree: true })
      await fireEvent.click(button('Load Gone too'))
      await tick()
      await tick()
      observer.disconnect()
      expect(status()).toBe(removed)
      expect(before).toEqual([removed, ''])

      // A dough that still exists loads as before.
      await fireEvent.click(button('Load Keep'))
      await tick()
      expect(status()).toBe('Loaded “Keep”.')
      expect(input(/^Hydration/).value).toBe('65')
    })
  })
})
