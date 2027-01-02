// @vitest-environment jsdom
/**
 * The header's account button draws the person's initials, so its accessible name starts with them (axe
 * label-content-name-mismatch: "Account menu" alone contained none of the visible text).
 */
import { cleanup, render, screen } from '@testing-library/react'
import { ConfigProvider } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { darkTheme, lightTheme } from '../../theme/tokens'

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
// antd's Popover measures its popup; jsdom has no ResizeObserver.
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ refetch: vi.fn() }) }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'light', setMode: vi.fn(), toggle: vi.fn() }) }))
vi.mock('../Notifications/NotificationsContext', () => ({ useNotifications: () => ({ notifications: [], setOpen: vi.fn() }) }))

import UserMenu from './UserMenu'

const renderMenu = (mode: 'dark' | 'light') => render(
  <MemoryRouter>
    <ConfigProvider theme={mode === 'dark' ? darkTheme : lightTheme}>
      <UserMenu />
    </ConfigProvider>
  </MemoryRouter>,
)

describe('UserMenu — the trigger\'s accessible name contains the text it shows (WCAG 2.5.3)', () => {
  afterEach(() => {
    cleanup()
    localStorage.removeItem('K_user')
  })

  it('starts with the initials the button draws, then says what it is', () => {
    localStorage.setItem('K_user', JSON.stringify({ user: { avatarURL: '', displayName: 'Tess Tenant', username: 'tess' } }))
    renderMenu('light')
    const trigger = screen.getByRole('button', { name: /Account menu$/ })
    expect(trigger.getAttribute('aria-label')).toBe('TT Account menu')
    expect(trigger.getAttribute('aria-label')).toContain(trigger.textContent)
  })

  it('a person with a photo draws no text, so the name is just what the button is', () => {
    localStorage.setItem('K_user', JSON.stringify({ user: { avatarURL: 'https://example.test/a.png', displayName: 'Tess Tenant', username: 'tess' } }))
    renderMenu('light')
    expect(screen.getByRole('button', { name: 'Account menu' }).getAttribute('aria-label')).toBe('Account menu')
    // The button says whose it is: the photo inside it is decoration, with an alt that says so.
    expect(document.querySelector('.ant-avatar img')?.getAttribute('alt')).toBe('')
  })
})
