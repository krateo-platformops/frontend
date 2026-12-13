// @vitest-environment jsdom
/**
 * The profile page (portal design-system audit, 2026-12, P25): it opened on a bare Card with no h1, a 200px
 * empty grey circle where the header shows "AA", and an empty mailto link for a user with no address.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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

describe('Profile', () => {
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
})
