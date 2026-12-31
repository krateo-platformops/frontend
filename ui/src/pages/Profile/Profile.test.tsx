// @vitest-environment jsdom
/**
 * The profile page (portal design-system audit, 2026-12, P25): it opened on a bare Card with no h1, a 200px
 * empty grey circle where the header shows "AA", and an empty mailto link for a user with no address.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const signOut = vi.hoisted(() => vi.fn())
const chooseLanguage = vi.hoisted(() => vi.fn())
const setMode = vi.hoisted(() => vi.fn())
const account = vi.hoisted(() => ({ languageAvailable: true }))
vi.mock('../../components/UserMenu/useAccountActions', () => ({
  useAccountActions: () => ({ chooseLanguage, languageAvailable: account.languageAvailable, locale: 'en', onSignOut: signOut }),
}))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'light', setMode, toggle: vi.fn() }) }))

import { PageScopeProvider, usePageScopeIgnored } from '../../context/PageScopeContext'

import Profile from './Profile'

const signIn = (user: Record<string, string>) => {
  localStorage.setItem('K_user', JSON.stringify({ groups: ['admins'], user: { avatarURL: '', displayName: 'Ada Admin', email: 'ada@example.test', username: 'ada', ...user } }))
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  vi.stubGlobal('ResizeObserver', class { disconnect = noop; observe = noop; unobserve = noop })
})

beforeEach(() => { localStorage.clear() })
afterEach(cleanup)

describe('Profile groups', () => {
  it('are one pill each', () => {
    signIn({})
    localStorage.setItem('K_user', JSON.stringify({ groups: ['admins', 'devs'], user: { avatarURL: '', displayName: 'Ada', email: '', username: 'ada' } }))
    render(<Profile />)
    expect(screen.getAllByRole('listitem').map((li) => li.textContent)).toEqual(['admins', 'devs'])
  })
})

const ScopeProbe = () => <span data-testid='scope-ignored'>{String(usePageScopeIgnored())}</span>

describe('Profile', () => {
  it('says the header scope has no effect here, and stops saying it when the page goes', () => {
    signIn({})
    const { unmount } = render(<PageScopeProvider><Profile /><ScopeProbe /></PageScopeProvider>)
    expect(screen.getByTestId('scope-ignored').textContent).toBe('true')
    unmount()
    render(<PageScopeProvider><ScopeProbe /></PageScopeProvider>)
    expect(screen.getByTestId('scope-ignored').textContent).toBe('false')
  })

  it('opens on a page title, an h1', () => {
    signIn({})
    render(<Profile />)
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Profile')
  })

  it('shows the initials the header shows, for a user without a photo', () => {
    signIn({})
    render(<Profile />)
    expect(screen.getByText('AA')).toBeTruthy()
  })

  it('links the address only when there is one', () => {
    signIn({})
    render(<Profile />)
    expect(screen.getByRole('link', { name: 'ada@example.test' }).getAttribute('href')).toBe('mailto:ada@example.test')
    cleanup()
    signIn({ email: '' })
    render(<Profile />)
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('has Preferences with the language and the theme, and one Sign out button', () => {
    signIn({})
    render(<Profile />)
    expect(screen.getByText('Preferences')).toBeTruthy()
    fireEvent.click(screen.getByText('Italiano'))
    expect(chooseLanguage).toHaveBeenCalledWith('it')
    fireEvent.click(screen.getByText('Dark'))
    expect(setMode).toHaveBeenCalledWith('dark')
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))
    expect(signOut).toHaveBeenCalledTimes(1)
  })

  it('says why the language cannot be changed instead of hiding it', () => {
    account.languageAvailable = false
    signIn({})
    render(<Profile />)
    expect(screen.getByText('Personal settings aren’t enabled on this platform. An administrator can turn them on.')).toBeTruthy()
    account.languageAvailable = true
  })
})
