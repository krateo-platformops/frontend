// @vitest-environment jsdom
/**
 * The menu holds the REAL Button widget, which stops its click from bubbling (a card that is itself clickable must not
 * also react). A stub does not do that, so a menu that closes on a bubbled click passed with stubs and stayed open
 * in the product: Pause, Delete, Pin and Share opened their dialog and left the menu over it.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ButtonWidgetData } from '../Button/Button'
import Button from '../Button/Button'

vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn(),
}))
vi.stubGlobal('ResizeObserver', class {
  disconnect() { return undefined }

  observe() { return undefined }

  unobserve() { return undefined }
})

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction, isActionLoading: false }) }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

const BUTTONS: Record<string, Partial<ButtonWidgetData>> = {
  'button-delete': { label: 'Delete' },
  'button-locked': { disabled: true, disabledReason: 'Not allowed here', label: 'Pin' },
  'button-pause': { label: 'Pause' },
}
vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => {
    const name = new URLSearchParams(widgetEndpoint.split('?')[1]).get('name') ?? ''
    const data: ButtonWidgetData = { actions: { rest: [{ headers: [], id: 'go', resourceRefId: 'r', type: 'rest' }] }, clickActionId: 'go', ...BUTTONS[name] }
    return <Button resourcesRefs={{ items: [] }} uid={name} widget={{} as never} widgetData={data} />
  },
}))

import Dropdown from './Dropdown'

const ref = (id: string) => ({ allowed: true, id, path: `/call?resource=buttons&apiVersion=widgets.templates.krateo.io/v1beta1&name=${id}&namespace=ns`, payload: {}, verb: 'GET' as const })
const ids = ['button-pause', 'button-delete', 'button-locked']
const menu = () => (
  <App>
    <Dropdown resourcesRefs={{ items: ids.map(ref) }} uid='d' widget={{} as never} widgetData={{ allowedResources: ['buttons'], ariaLabel: 'More actions', items: ids.map((resourceRefId) => ({ resourceRefId })) }} />
  </App>
)
const hidden = (panel: HTMLElement) => /ant-dropdown-hidden/.test(panel.closest('.ant-dropdown')?.className ?? '')
const openMenu = () => {
  fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
  return screen.getByRole('menu')
}

describe('Dropdown holding the real Button widget', () => {
  beforeEach(() => { handleAction.mockClear() })
  afterEach(() => { cleanup() })

  it('closes when an entry is clicked, and the entry still runs its action', async () => {
    render(menu())
    const panel = openMenu()
    expect(hidden(panel)).toBe(false)
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }))
    expect(handleAction).toHaveBeenCalledTimes(1)
    await waitFor(() => { expect(hidden(panel)).toBe(true) })
  })

  it('closes when an entry is chosen from the keyboard, and focus is back on the menu button', async () => {
    render(menu())
    const panel = openMenu()
    const entry = screen.getByRole('button', { name: 'Pause' })
    entry.focus()
    // Enter or Space on a focused button is a click the browser makes itself.
    fireEvent.click(entry)
    expect(handleAction).toHaveBeenCalledTimes(1)
    await waitFor(() => { expect(hidden(panel)).toBe(true) })
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'More actions' }))
  })

  it('a locked entry does not close the menu and does nothing', () => {
    render(menu())
    const panel = openMenu()
    const locked = screen.getByRole('button', { name: 'Pin' })
    fireEvent.click(locked)
    fireEvent.click(locked.closest('span') as HTMLElement)
    expect(handleAction).not.toHaveBeenCalled()
    expect(hidden(panel)).toBe(false)
  })

  it('a click on the space around the entries does not close it', () => {
    render(menu())
    const panel = openMenu()
    fireEvent.click(panel)
    expect(hidden(panel)).toBe(false)
  })
})
