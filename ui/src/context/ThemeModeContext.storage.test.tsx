// @vitest-environment jsdom
/**
 * Storage the browser denies (a sandboxed frame, blocked site data, a private window) throws on ACCESS.
 * The theme mode is read in the first render and written in an effect, on every route, public pages
 * included, so neither may let that exception out: the choice is just not remembered.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { ThemeModeProvider, useThemeMode } from './ThemeModeContext'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const Probe = () => <p>{useThemeMode().mode}</p>

describe('theme mode with storage denied', () => {
  it('renders, following the OS, when reading storage throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new DOMException('Access to storage is not allowed from this context.', 'SecurityError') })
    render(<ThemeModeProvider><Probe /></ThemeModeProvider>)
    expect(screen.getByText('light')).toBeTruthy()
  })

  it('does not throw when writing storage throws', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Access to storage is not allowed from this context.', 'SecurityError') })
    expect(() => render(<ThemeModeProvider><Probe /></ThemeModeProvider>)).not.toThrow()
    expect(screen.getByText('light')).toBeTruthy()
  })
})
