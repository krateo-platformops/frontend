// @vitest-environment jsdom
/**
 * The account menu's Sign out goes through the shared sign-out (utils/logout.signOut), the same path as
 * the /logout route and the session-expired prompt, so it ends the identity provider's session too.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
  localStorage.setItem('K_user', JSON.stringify({ user: { displayName: 'Test User', username: 'test-user' } }))
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

it('Sign out is the shared sign-out, landing on /login, with the config refetch as its cleanup step', async () => {
  render(
    <MemoryRouter>
      <ConfigProvider>
        <App>
          <UserMenu />
        </App>
      </ConfigProvider>
    </MemoryRouter>,
  )
  fireEvent.click(screen.getByRole('button', { name: /Account menu$/ }))
  fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))

  await waitFor(() => { expect(signOut).toHaveBeenCalledTimes(1) })
  expect(signOut.mock.calls[0][0]).toBe('/login')
  await signOut.mock.calls[0][1]?.()
  expect(refetch).toHaveBeenCalledTimes(1)
})
