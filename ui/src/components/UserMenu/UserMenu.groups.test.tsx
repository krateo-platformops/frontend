// @vitest-environment jsdom
/**
 * The account menu shows the person's real groups, not authn's markers (`krateo:principal:human`, `krateo:loa:*`).
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App, ConfigProvider } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ refetch: vi.fn() }) }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'light', setMode: vi.fn(), toggle: vi.fn() }) }))
vi.mock('../Notifications/NotificationsContext', () => ({ useNotifications: () => ({ notifications: [], setOpen: vi.fn() }) }))
vi.mock('../../i18n/usePersonalLocale', () => ({ usePersonalLocale: () => ({ available: true, save: vi.fn() }) }))

import UserMenu from './UserMenu'

library.add(fas)

const open = async (groups: string[]) => {
  localStorage.setItem('K_user', JSON.stringify({ groups, user: { displayName: 'Test User', username: 'test-user' } }))
  render(<MemoryRouter><ConfigProvider><App><UserMenu /></App></ConfigProvider></MemoryRouter>)
  fireEvent.click(screen.getByRole('button', { name: /Account menu$/ }))
  await screen.findByRole('menuitem', { name: 'Profile' })
}

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('UserMenu groups', () => {
  it('shows real groups and no marker', async () => {
    await open(['admins', 'krateo:principal:human', 'krateo:loa:2'])
    expect(document.body.textContent).toContain('admins')
    expect(document.body.textContent).not.toMatch(/krateo:principal|krateo:loa/)
  })

  it('only markers: no group line at all', async () => {
    await open(['krateo:principal:human'])
    expect(document.body.textContent).not.toMatch(/krateo:principal/)
    expect(document.querySelector('[class*="role"]')).toBeNull()
  })
})
