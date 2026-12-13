import { render, screen } from '@testing-library/svelte'
import { describe, expect, test } from 'vitest'
import App from './App.svelte'

describe('App smoke test', () => {
  test('renders the app heading', () => {
    render(App)
    const heading = screen.getByRole('heading', { level: 1 })
    expect(heading.textContent).toBe('Dough Calculator')
  })
})
