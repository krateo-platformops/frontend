// @vitest-environment jsdom
/**
 * The header follows the width it HAS, not the window's: an open Agentiko panel with its conversation list leaves
 * the page ~400 px in a 1240 px window, and the window's breakpoints never see that. Below 720 px of header the
 * search and Agentiko are icons (the shell marks the chrome with `data-header-icons`, the CSS does the rest);
 * below 520 px the bell and the theme switch also move into the account menu, as on a phone.
 */
import { cleanup, render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setViewportWidth } from '../../test/viewportWidth'

const toggleTheme = vi.fn()
const openNotifications = vi.fn()

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { INIT: '/call?resource=layouts&name=app-shell&namespace=krateo-system' } }, refetch: vi.fn() }),
}))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'light', setMode: vi.fn(), toggle: toggleTheme }) }))
vi.mock('../Notifications/NotificationsContext', () => ({
  NotificationsProvider: ({ children }: { children: unknown }) => children,
  useNotifications: () => ({ isLoading: false, notifications: [], open: false, scope: undefined, setOpen: openNotifications }),
}))
// The header-context (tenant tag + project picker) is a server-driven widget; its stand-in names it.
vi.mock('../WidgetRenderer', () => ({ default: ({ widgetEndpoint }: { widgetEndpoint: string }) => <span data-testid='widget'>{widgetEndpoint}</span> }))
vi.mock('../CommandPalette', () => ({ default: () => <button type='button'>Search</button> }))
vi.mock('../Agentiko', () => ({
  AgentikoProvider: ({ children }: { children: unknown }) => children,
  AgentikoShell: ({ children }: { children: unknown }) => children,
  AgentikoToggle: () => <button type='button'>Agentiko</button>,
}))


const { HeaderChrome } = await import('./Shell')

let headerWidth = 0
vi.stubGlobal('ResizeObserver', class {
  constructor(private readonly callback: (entries: unknown[]) => void) {}
  disconnect = vi.fn()
  observe = () => { this.callback([{ contentRect: { width: headerWidth } }]) }
  unobserve = vi.fn()
})

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const renderIn = (windowWidth: number, ownWidth: number) => {
  setViewportWidth(windowWidth)
  headerWidth = ownWidth
  return render(<MemoryRouter><header><HeaderChrome /></header></MemoryRouter>)
}

const chrome = () => screen.getByRole('banner').firstElementChild as HTMLElement

describe('the header follows its own width', () => {
  it('1240 px window, 1000 px header: everything is as before', () => {
    renderIn(1240, 1000)
    expect(chrome().hasAttribute('data-header-icons')).toBe(false)
    for (const name of ['Search', 'Notifications', 'Switch to dark mode', 'Agentiko', /Account menu$/]) {
      expect(within(chrome()).queryByRole('button', { name }), String(name)).not.toBeNull()
    }
  })

  it('1240 px window, 600 px header: search and Agentiko are icons, the bell and the theme switch stay', () => {
    renderIn(1240, 600)
    expect(chrome().hasAttribute('data-header-icons')).toBe(true)
    expect(within(chrome()).queryByRole('button', { name: 'Notifications' })).not.toBeNull()
  })

  it('1240 px window, 400 px header: as on a phone, the bell and the theme switch are in the account menu', () => {
    renderIn(1240, 400)
    expect(chrome().hasAttribute('data-header-icons')).toBe(true)
    for (const name of ['Search', 'Agentiko', /Account menu$/]) {
      expect(within(chrome()).queryByRole('button', { name }), String(name)).not.toBeNull()
    }
    expect(within(chrome()).queryByRole('button', { name: 'Notifications' })).toBeNull()
    expect(within(chrome()).queryByRole('button', { name: 'Switch to dark mode' })).toBeNull()
  })

  it('a phone keeps the labels: a 390 px window is not an icons-only header', () => {
    renderIn(390, 330)
    expect(chrome().hasAttribute('data-header-icons')).toBe(false)
  })

  it('a header not yet measured keeps the full chrome', () => {
    renderIn(1240, 0)
    expect(chrome().hasAttribute('data-header-icons')).toBe(false)
    expect(within(chrome()).queryByRole('button', { name: 'Notifications' })).not.toBeNull()
  })
})
