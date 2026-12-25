// @vitest-environment jsdom
/** The account menu's "Switch to light/dark mode" row is not listed when the saved Theme fixes the mode (it would do nothing); with the mode open it is there. */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App, ConfigProvider } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }))
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })

const harness = vi.hoisted(() => ({ locked: true }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ refetch: vi.fn() }) }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'dark', modeLocked: harness.locked, setMode: vi.fn(), toggle: vi.fn() }) }))
vi.mock('../Notifications/NotificationsContext', () => ({ useNotifications: () => ({ notifications: [], setOpen: vi.fn() }) }))
vi.mock('../../i18n/usePersonalLocale', () => ({ usePersonalLocale: () => ({ available: true, save: vi.fn() }) }))

import UserMenu from './UserMenu'

library.add(fas)
afterEach(cleanup)

const open = async () => {
  render(<MemoryRouter><ConfigProvider><App><UserMenu /></App></ConfigProvider></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /Account menu$/ }))
  await screen.findByRole('menuitem', { name: 'Profile' })
}

describe('the account menu with a mode the Theme fixes', () => {
  it('has no switch row', async () => {
    harness.locked = true
    await open()
    expect(screen.queryByRole('menuitem', { name: /Switch to (light|dark) mode/ })).toBeNull()
  })
  it('with the mode open the row is there', async () => {
    harness.locked = false
    await open()
    expect(screen.getByRole('menuitem', { name: 'Switch to light mode' })).toBeTruthy()
  })
})
