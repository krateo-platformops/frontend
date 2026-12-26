// @vitest-environment jsdom
/**
 * The header's "…" menu from the keyboard (the whole set): ArrowDown on its button opens it and the focus goes to the first entry;
 * ArrowUp/ArrowDown move over the entries, locked ones included, and wrap; Home and End go to the first and the last; Escape closes it and
 * the focus is on the button; choosing an entry puts the focus back on the button before its action runs (a cancelled confirmation then
 * returns there). A locked entry is reachable, says aria-disabled, is described by its reason, and does nothing on Enter, Space or a click.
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
const focusAtAction: Array<Element | null> = []
const handleAction = vi.fn((..._args: unknown[]) => {
  focusAtAction.push(document.activeElement)
  return Promise.resolve()
})
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction, isActionLoading: false }) }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

const SHARE = 'Sharing is not switched on for this platform.'
const BUTTONS: Record<string, Partial<ButtonWidgetData>> = {
  'b-delete': { label: 'Delete' },
  'b-pause': { label: 'Pause' },
  'b-share': { disabled: true, disabledReason: SHARE, label: 'Share' },
}
vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => {
    const name = new URLSearchParams(widgetEndpoint.split('?')[1]).get('name') ?? ''
    return <Button resourcesRefs={{ items: [] }} uid={name} widget={{} as never} widgetData={{ actions: { rest: [{ headers: [], id: 'go', resourceRefId: 'r', type: 'rest' }] }, clickActionId: 'go', ...BUTTONS[name] }} />
  },
}))

import Dropdown from './Dropdown'

const ref = (id: string) => ({ allowed: true, id, path: `/call?resource=buttons&apiVersion=widgets.templates.krateo.io/v1beta1&name=${id}&namespace=ns`, payload: {}, verb: 'GET' as const })
const ids = ['b-pause', 'b-share', 'b-delete']
const menu = () => (
  <App>
    <Dropdown resourcesRefs={{ items: ids.map(ref) }} uid='d' widget={{} as never} widgetData={{ allowedResources: ['buttons'], ariaLabel: 'More actions', items: ids.map((resourceRefId) => ({ resourceRefId })) }} />
  </App>
)
const trigger = () => screen.getByRole('button', { name: 'More actions' })
const key = (name: string, code: number) => fireEvent.keyDown(document.activeElement ?? document.body, { code: name, key: name, keyCode: code })
const focused = () => (document.activeElement?.textContent ?? '').trim()
const hidden = () => /ant-dropdown-hidden/.test(document.querySelector('.ant-dropdown')?.className ?? 'ant-dropdown-hidden')

const openFromKeyboard = async () => {
  render(menu())
  trigger().focus()
  fireEvent.keyDown(trigger(), { code: 'ArrowDown', key: 'ArrowDown', keyCode: 40 })
  await waitFor(() => { expect(focused()).toContain('Pause') })
}

describe('the header menu from the keyboard', () => {
  beforeEach(() => {
    handleAction.mockClear()
    focusAtAction.length = 0
  })
  afterEach(() => { cleanup() })

  it('ArrowDown on the closed button opens it, and the focus is on the first entry', async () => {
    await openFromKeyboard()
    expect(hidden()).toBe(false)
  })

  it('ArrowDown and ArrowUp move over every entry, the locked one included, and wrap; Home and End go to the ends', async () => {
    await openFromKeyboard()
    key('ArrowDown', 40)
    expect(focused()).toContain('Share')
    key('ArrowDown', 40)
    expect(focused()).toContain('Delete')
    key('ArrowDown', 40)
    expect(focused()).toContain('Pause')
    key('ArrowUp', 38)
    expect(focused()).toContain('Delete')
    key('Home', 36)
    expect(focused()).toContain('Pause')
    key('End', 35)
    expect(focused()).toContain('Delete')
  })

  it('the locked entry says aria-disabled, is described by its reason, and Enter, Space and a click do nothing', async () => {
    await openFromKeyboard()
    key('ArrowDown', 40)
    const locked = document.activeElement as HTMLElement
    expect(locked.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(locked.getAttribute('aria-describedby') ?? '')?.textContent).toBe(SHARE)
    key('Enter', 13)
    key(' ', 32)
    fireEvent.click(locked)
    expect(handleAction).not.toHaveBeenCalled()
    expect(hidden()).toBe(false)
  })

  it('Escape closes the menu and the focus is on the button', async () => {
    await openFromKeyboard()
    key('Escape', 27)
    await waitFor(() => { expect(document.activeElement).toBe(trigger()) })
  })

  it('choosing an entry puts the focus back on the button before the action runs', async () => {
    await openFromKeyboard()
    fireEvent.click(document.activeElement as HTMLElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    expect(focusAtAction[0]).toBe(trigger())
  })
})
