// @vitest-environment jsdom
/** The Profile page's colour-mode choice is not drawn when the saved Theme fixes the mode; the card is not left empty (language and sign out stay). */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const harness = vi.hoisted(() => ({ locked: true }))
vi.mock('../../components/UserMenu/useAccountActions', () => ({ useAccountActions: () => ({ chooseLanguage: vi.fn(), languageAvailable: true, locale: 'en', onSignOut: vi.fn() }) }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'dark', modeLocked: harness.locked, setMode: vi.fn(), toggle: vi.fn() }) }))

import Profile from './Profile'

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', { value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }), writable: true })
  vi.stubGlobal('ResizeObserver', class { disconnect = noop; observe = noop; unobserve = noop })
})
afterEach(cleanup)

describe('Profile with a mode the Theme fixes', () => {
  it('has no theme choice, and the preferences card keeps the language and the sign-out button', () => {
    harness.locked = true
    localStorage.setItem('K_user', JSON.stringify({ groups: [], user: { avatarURL: '', displayName: 'Ada', email: '', username: 'ada' } }))
    render(<Profile />)
    expect(screen.queryByRole('radiogroup', { name: 'Theme' })).toBeNull()
    expect(screen.queryByText('Dark')).toBeNull()
    expect(screen.getByRole('radiogroup', { name: 'Language' })).toBeTruthy()
    expect(screen.getByRole('button', { name: /Sign out/ })).toBeTruthy()
  })
  it('with the mode open the choice is there', () => {
    harness.locked = false
    render(<Profile />)
    expect(screen.getByRole('radiogroup', { name: 'Theme' })).toBeTruthy()
  })
})
