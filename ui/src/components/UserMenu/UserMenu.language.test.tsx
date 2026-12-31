// @vitest-environment jsdom
/**
 * The account menu's Language item (X2): a submenu on the existing antd Menu, English and Italiano each
 * in its own language, the check on the one in force. The choice is kept in the person's own store and
 * applied only AFTER the write succeeds; a failed write keeps the old language and says so. Without the
 * per-person store the item is disabled, never hidden, with its reason as visible text.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { App, ConfigProvider } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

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

vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ refetch: vi.fn() }) }))
vi.mock('../../context/ThemeModeContext', () => ({ useThemeMode: () => ({ mode: 'light', setMode: vi.fn(), toggle: vi.fn() }) }))
vi.mock('../Notifications/NotificationsContext', () => ({ useNotifications: () => ({ notifications: [], setOpen: vi.fn() }) }))

const store = vi.hoisted(() => ({ available: true, save: vi.fn() }))
vi.mock('../../i18n/usePersonalLocale', () => ({ usePersonalLocale: () => ({ available: store.available, save: store.save }) }))

import { getLocale, setLocale } from '../../i18n'

import UserMenu from './UserMenu'

library.add(fas)

const renderMenu = (props: { withPageUtilities?: boolean } = {}) => render(
  <MemoryRouter>
    <ConfigProvider>
      <App>
        <UserMenu {...props} />
      </App>
    </ConfigProvider>
  </MemoryRouter>,
)

const openAccountMenu = async () => {
  fireEvent.click(screen.getByRole('button', { name: /Account menu$/ }))
  await screen.findByRole('menuitem', { name: 'Profile' })
}

/** The Language row of the open menu: the submenu title (an `ant-menu-submenu-title`). */
const languageTitle = (): HTMLElement => {
  const title = [...document.querySelectorAll<HTMLElement>('.ant-menu-submenu-title')].find((element) => /Language|Lingua/.test(element.textContent ?? ''))
  if (!title) { throw new Error('no Language row') }
  return title
}

const expand = async () => {
  fireEvent.mouseEnter(languageTitle())
  fireEvent.click(languageTitle())
  await waitFor(() => { expect(document.querySelectorAll('.ant-menu-item').length).toBeGreaterThan(2) })
}

const choice = (name: string): HTMLElement => {
  const found = [...document.querySelectorAll<HTMLElement>('.ant-menu-item')].find((element) => element.textContent?.trim() === name)
  if (!found) { throw new Error(`no ${name} choice`) }
  return found
}

beforeEach(async () => {
  localStorage.setItem('K_user', JSON.stringify({ user: { displayName: 'Test User', username: 'test-user' } }))
  store.available = true
  store.save = vi.fn(() => Promise.resolve())
  await setLocale('en')
})
afterEach(async () => {
  cleanup()
  localStorage.clear()
  await setLocale('en')
  vi.restoreAllMocks()
})

describe('enabled', () => {
  it('sits after Profile with the language in force as its value, then the theme row; Sign out is a button below, apart', async () => {
    renderMenu()
    await openAccountMenu()
    expect(languageTitle().textContent).toContain('English')
    expect(languageTitle().getAttribute('aria-disabled')).not.toBe('true')
    const order = [...document.querySelectorAll('.ant-menu > li, .ant-menu > .ant-menu-submenu')]
      .map((element) => (element.classList.contains('ant-menu-item-divider') ? '---' : (element.textContent ?? '').replace(/\s+/g, ' ').trim()))
    expect(order).toEqual(['Profile', 'LanguageEnglish', 'Switch to dark mode'])
  })

  it('lists English and Italiano each in its own language, with the check on the one in force', async () => {
    renderMenu()
    await openAccountMenu()
    await expand()
    expect(choice('English').classList.contains('ant-menu-item-selected')).toBe(true)
    expect(choice('Italiano').classList.contains('ant-menu-item-selected')).toBe(false)
    expect(choice('English').querySelector('[data-icon="check"]')).not.toBeNull()
    expect(choice('Italiano').querySelector('[data-icon="check"]')).toBeNull()
  })

  it('applies the language only AFTER the write has succeeded, in place', async () => {
    let finish: () => void = () => undefined
    store.save = vi.fn(() => new Promise<void>((resolve) => { finish = resolve }))
    renderMenu()
    await openAccountMenu()
    await expand()
    fireEvent.click(choice('Italiano'))
    await waitFor(() => { expect(store.save).toHaveBeenCalledWith('it') })
    // The write is still out: nothing has changed, the check is where it was.
    expect(getLocale()).toBe('en')
    expect(choice('English').classList.contains('ant-menu-item-selected')).toBe(true)

    await act(() => {
      finish()
      return Promise.resolve()
    })
    await waitFor(() => { expect(getLocale()).toBe('it') })
    // The row now reads in Italian, the check moved, and the names did not translate.
    await waitFor(() => { expect(languageTitle().textContent).toContain('Lingua') })
    expect(languageTitle().textContent).toContain('Italiano')
    expect(choice('Italiano').classList.contains('ant-menu-item-selected')).toBe(true)
    expect(choice('English').textContent?.trim()).toBe('English')
  })

  it('a failed write keeps the old language and says it was not saved', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    store.save = vi.fn(() => Promise.reject(new Error('the language was not saved (403)')))
    renderMenu()
    await openAccountMenu()
    await expand()
    fireEvent.click(choice('Italiano'))
    await waitFor(() => { expect(store.save).toHaveBeenCalledWith('it') })
    expect(await screen.findByText('The language was not saved, so it was not changed.')).toBeTruthy()
    expect(getLocale()).toBe('en')
    expect(choice('English').classList.contains('ant-menu-item-selected')).toBe(true)
    expect(choice('Italiano').classList.contains('ant-menu-item-selected')).toBe(false)
  })

  it('choosing the language already in force writes nothing', async () => {
    renderMenu()
    await openAccountMenu()
    await expand()
    fireEvent.click(choice('English'))
    await Promise.resolve()
    expect(store.save).not.toHaveBeenCalled()
  })
})

describe('disabled: no per-person store on this platform', () => {
  beforeEach(() => { store.available = false })

  it('is still there, disabled, with its reason as visible text under the label and the language in force as its value', async () => {
    renderMenu()
    // Opened by its English names (the test finds the menu by them), then the locale moves: the open
    // menu re-renders in Italian.
    await openAccountMenu()
    await act(async () => { await setLocale('it') })
    const title = languageTitle()
    expect(title.getAttribute('aria-disabled')).toBe('true')
    // The reason is text inside the item (read by a screen reader with the label), not a tooltip,
    // in the language in force; the value is that language: the Platform's default.
    expect(within(title).getByText('Le impostazioni personali non sono abilitate su questa piattaforma. Un amministratore può abilitarle.')).toBeTruthy()
    expect(title.textContent).toContain('Italiano')
  })

  it('says it in English with the English default, and never opens', async () => {
    renderMenu()
    await openAccountMenu()
    expect(within(languageTitle()).getByText('Personal settings aren’t enabled on this platform. An administrator can turn them on.')).toBeTruthy()
    fireEvent.mouseEnter(languageTitle())
    fireEvent.click(languageTitle())
    expect(document.querySelector('.ant-menu-submenu-open')).toBeNull()
    expect(store.save).not.toHaveBeenCalled()
    expect(document.querySelector('.ant-tooltip')).toBeNull()
  })
})

describe('narrow', () => {
  it('goes inline below `sm` and sits after Notifications, Profile', async () => {
    renderMenu({ withPageUtilities: true })
    await openAccountMenu()
    expect(document.querySelector('.ant-menu-inline')).not.toBeNull()
    expect(document.querySelector('.ant-menu-vertical')).toBeNull()
    const order = [...document.querySelectorAll('.ant-menu > li, .ant-menu > .ant-menu-submenu')]
      .map((element) => (element.classList.contains('ant-menu-item-divider') ? '---' : (element.textContent ?? '').replace(/\s+/g, ' ').trim()))
    expect(order).toEqual(['Notifications', 'Profile', 'LanguageEnglish', 'Switch to dark mode'])
  })

  it('is a vertical menu with a flyout on a wide screen', async () => {
    renderMenu()
    await openAccountMenu()
    expect(document.querySelector('.ant-menu-vertical')).not.toBeNull()
  })
})
