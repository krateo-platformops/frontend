// @vitest-environment jsdom
/**
 * A locked entry of the header's "…" menu says why under its label, as text, and is tied to that text; on a phone a tooltip
 * is never read. The same Button outside a menu keeps its note on hover and focus, and a free entry has no such text.
 */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, describe, expect, it, vi } from 'vitest'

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
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(), isActionLoading: false }) }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

const SHARE = 'Sharing is not switched on for this platform.'
const DELETE = 'Only the people who administer the project can delete it.'
const BUTTONS: Record<string, Partial<ButtonWidgetData>> = {
  'b-delete': { disabled: true, disabledReason: DELETE, label: 'Delete' },
  'b-pause': { label: 'Pause' },
  'b-share': { disabled: true, disabledReason: SHARE, label: 'Share' },
}
vi.mock('../../components/WidgetRenderer', () => ({
  default: ({ widgetEndpoint }: { widgetEndpoint: string }) => {
    const name = new URLSearchParams(widgetEndpoint.split('?')[1]).get('name') ?? ''
    return <Button resourcesRefs={{ items: [] }} uid={name} widget={{} as never} widgetData={{ actions: {}, ...BUTTONS[name] } as ButtonWidgetData} />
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

describe('the header menu, a locked entry', () => {
  afterEach(() => { cleanup() })

  it('says why as text under its own label, without any hover', () => {
    render(menu())
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    const panel = screen.getByRole('menu')
    expect(within(panel).getByText(SHARE)).not.toBeNull()
    expect(within(panel).getByText(DELETE)).not.toBeNull()
  })

  it('is tied to that text: the entry is described by it', () => {
    render(menu())
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    const panel = screen.getByRole('menu')
    for (const [name, reason] of [['Share', SHARE], ['Delete', DELETE]]) {
      const entry = within(panel).getByRole('button', { name })
      const describedBy = entry.getAttribute('aria-describedby') ?? ''
      expect(describedBy, `${name} is described by something`).not.toBe('')
      expect(document.getElementById(describedBy)?.textContent).toBe(reason)
    }
  })

  it('a free entry is described by nothing, and the reasons are not drawn twice', () => {
    render(menu())
    fireEvent.click(screen.getByRole('button', { name: 'More actions' }))
    const panel = screen.getByRole('menu')
    expect(within(panel).getByRole('button', { name: 'Pause' }).getAttribute('aria-describedby')).toBeNull()
    expect(within(panel).getAllByText(SHARE)).toHaveLength(1)
  })
})

describe('the same locked Button outside a menu', () => {
  afterEach(() => { cleanup() })

  it('keeps its note on hover and focus: no reason text is drawn beside it', () => {
    const { container } = render(<App><Button resourcesRefs={{ items: [] }} uid='x' widget={{} as never} widgetData={{ actions: {}, ...BUTTONS['b-share'] } as ButtonWidgetData} /></App>)
    expect(container.textContent).not.toContain(SHARE)
    expect(screen.getByRole('button', { name: 'Share' }).getAttribute('aria-describedby')).toBeNull()
  })
})
