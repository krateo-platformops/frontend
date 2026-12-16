// @vitest-environment jsdom
/**
 * The sidebar footer's avatar, for a user without a photo: an initial on antd's default avatar
 * fill (`colorTextPlaceholder`). In dark that fill is #8C86A0, where the white initial measured
 * 3.48:1; the theme gives the Avatar the dark ink in dark (5.47:1, pinned in
 * tokens.contrast.test.ts). Light keeps antd's white on #6A6480 (5.60:1).
 *
 * The shell's server-driven and agent-driven pieces are stubbed, as in HeaderChrome's suite: only
 * the footer renders here.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App, ConfigProvider, theme } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { paintedFill, paintedInk, toHex } from '../../test/paintedColour'
import { colorDark, darkTheme, lightTheme } from '../../theme/tokens'

// antd's Avatar subscribes to its responsive observer, which reads matchMedia; jsdom has none.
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
// The Avatar measures its initials to scale them into the disc; jsdom has no ResizeObserver.
vi.stubGlobal('__APP_BUILD__', 'abc1234')
vi.stubGlobal('__APP_VERSION__', '1.9.3')
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { INIT: '' } }, refetch: vi.fn() }) }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'light', setMode: vi.fn(), toggle: vi.fn() }) }))
vi.mock('../Notifications/NotificationsContext', () => ({
  NotificationsProvider: ({ children }: { children: unknown }) => children,
  useNotifications: () => ({ notifications: [], setOpen: vi.fn() }),
}))
vi.mock('../../i18n/usePersonalLocale', () => ({ usePersonalLocale: () => ({ available: true, save: vi.fn() }) }))
vi.mock('../WidgetRenderer', () => ({ default: () => null }))
vi.mock('../CommandPalette', () => ({ default: () => null }))
vi.mock('../Agentiko', () => ({
  AgentikoProvider: ({ children }: { children: unknown }) => children,
  AgentikoShell: ({ children }: { children: unknown }) => children,
  AgentikoToggle: () => null,
}))

const { SiderFooter } = await import('./Shell')

const renderFooter = (mode: 'dark' | 'light') => render(
  <MemoryRouter>
    <ConfigProvider theme={mode === 'dark' ? darkTheme : lightTheme}>
      <App><SiderFooter /></App>
    </ConfigProvider>
  </MemoryRouter>,
)

const avatar = (container: HTMLElement) => {
  const found = container.querySelector<HTMLElement>('.ant-avatar')
  if (!found) { throw new Error('no footer avatar rendered') }
  return found
}

describe('SiderFooter — a photo-less user\'s initial takes the dark ink in dark mode only', () => {
  beforeEach(() => { localStorage.setItem('K_user', JSON.stringify({ user: { displayName: 'Ada Lovelace', username: 'ada' } })) })
  afterEach(() => {
    cleanup()
    localStorage.removeItem('K_user')
  })

  it('dark: the initial is the dark ink on the default avatar fill', () => {
    const disc = avatar(renderFooter('dark').container)
    expect(disc.textContent).toBe('AL')
    expect(paintedFill(disc)).toBe(toHex(theme.getDesignToken(darkTheme).colorTextPlaceholder))
    expect(paintedInk(disc)).toBe(toHex(colorDark.panelbg))
  })

  it('a user whose avatarURL is empty gets the initial, not an empty image', () => {
    localStorage.setItem('K_user', JSON.stringify({ user: { avatarURL: '', displayName: 'Ada Lovelace', username: 'ada' } }))
    const disc = avatar(renderFooter('dark').container)
    expect(disc.querySelector('img')).toBeNull()
    expect(disc.textContent).toBe('AL')
  })

  it('light: the initial stays white on the default avatar fill', () => {
    const disc = avatar(renderFooter('light').container)
    expect(paintedFill(disc)).toBe(toHex(theme.getDesignToken(lightTheme).colorTextPlaceholder))
    expect(paintedInk(disc)).toBe('#ffffff')
  })
})

describe('SiderFooter: the user block is a real button that opens the account menu (FE-D6)', () => {
  beforeEach(() => { localStorage.setItem('K_user', JSON.stringify({ user: { displayName: 'Ada Lovelace', username: 'ada' } })) })
  afterEach(() => {
    cleanup()
    localStorage.removeItem('K_user')
  })

  it('is one button naming the person and what it opens, and the name is drawn beside the avatar', () => {
    const { container } = renderFooter('light')
    const button = screen.getByRole('button', { name: /Account menu$/ })
    expect(button.getAttribute('aria-haspopup')).toBe('menu')
    expect(button.textContent).toContain('Ada Lovelace')
    expect(container.querySelectorAll('button')).toHaveLength(1)
  })

  it('opens the account menu, which carries the build marker the footer no longer shows', async () => {
    const { container } = renderFooter('light')
    expect(container.textContent).not.toContain('build 1.9.3')
    fireEvent.click(screen.getByRole('button', { name: /Account menu$/ }))
    expect(await screen.findByText('build 1.9.3 · abc1234')).toBeTruthy()
  })
})
