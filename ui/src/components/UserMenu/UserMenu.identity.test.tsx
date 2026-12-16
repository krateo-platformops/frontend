// @vitest-environment jsdom
/**
 * The account menu opens with who the person is (name, address, groups) and has one Sign out, a button apart
 * from the list. Its Sign out goes through the shared sign-out (utils/logout.signOut), the same path as
 * the /logout route and the session-expired prompt, so it ends the identity provider's session too.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App, ConfigProvider } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })

const refetch = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ refetch }) }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'light', setMode: vi.fn(), toggle: vi.fn() }) }))
vi.mock('../Notifications/NotificationsContext', () => ({ useNotifications: () => ({ notifications: [], setOpen: vi.fn() }) }))
vi.mock('../../i18n/usePersonalLocale', () => ({ usePersonalLocale: () => ({ available: true, save: vi.fn() }) }))

const signOut = vi.hoisted(() => vi.fn((_to: string, _before?: () => Promise<void>) => Promise.resolve()))
vi.mock('../../utils/logout', () => ({ signOut }))

import UserMenu from './UserMenu'

library.add(fas)

beforeEach(() => {
  localStorage.setItem('K_user', JSON.stringify({ groups: ['devs'], user: { displayName: 'Test User', email: 'tu@example.test', username: 'test-user' } }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

it('opens on the identity card: name, address and groups', async () => {
  render(<MemoryRouter><ConfigProvider><App><UserMenu /></App></ConfigProvider></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /Account menu$/ }))
  await screen.findByRole('button', { name: 'Sign out' })
  expect(screen.getByText('Test User')).toBeTruthy()
  expect(screen.getByText('tu@example.test')).toBeTruthy()
  expect(screen.getByText('devs')).toBeTruthy()
})

it('has exactly one Sign out, and it is a button, not a menu row', async () => {
  render(<MemoryRouter><ConfigProvider><App><UserMenu /></App></ConfigProvider></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /Account menu$/ }))
  await screen.findByRole('button', { name: 'Sign out' })
  expect(screen.getAllByText(/sign out|log ?out/i)).toHaveLength(1)
  expect(screen.queryByRole('menuitem', { name: /sign out|log ?out/i })).toBeNull()
})
