// @vitest-environment jsdom
/**
 * S (reviewer feedback): a `?tab=<label>` query param selects the initial Tabs tab, so
 * hand-offs like `/observability?svc=…&tab=Telemetry` land on the logs instead of the default
 * first tab. Absent / non-matching param → antd's default (first tab), i.e. no behaviour change.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type * as UtilsModule from '../../utils/utils'

import Tabs, { type TabsWidgetData } from './Tabs'

// The tab body renders WidgetRenderer (which would fetch) — stub it; we only assert tab selection.
vi.mock('../../components/WidgetRenderer', () => ({ default: () => <div data-testid='wr' /> }))
vi.mock('../../utils/utils', async (importOriginal) => ({
  ...(await importOriginal<typeof UtilsModule>()),
  getEndpointUrl: () => 'http://example.test/endpoint',
}))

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

const widgetData: TabsWidgetData = {
  allowedResources: ['cols'],
  items: [
    { label: 'Reconciliation', resourceRefId: 'obs-tab-reconciliation' },
    { label: 'Telemetry', resourceRefId: 'obs-tab-telemetry' },
    { label: 'Components', resourceRefId: 'obs-tab-components' },
  ],
}

// No cast: `widgetData` is declared as the widget's own TabsWidgetData, so this fixture is checked
// against the real shape. The `as any` it replaces meant a fixture could drift from the widget
// and the test would still compile.
const renderTabs = () => render(<Tabs resourcesRefs={{ items: [] }} uid='obs-main' widgetData={widgetData} />)

const setSearch = (search: string) => {
  Object.defineProperty(window, 'location', {
    configurable: true,
    value: new URL(`http://localhost/observability${search}`),
  })
}

const selected = (name: string) => screen.getByRole('tab', { name }).getAttribute('aria-selected')

describe('Tabs — deep-linkable active tab (?tab=)', () => {
  afterEach(cleanup)

  it('opens the tab named by ?tab= (case-insensitive)', () => {
    setSearch('?svc=snowplow&tab=telemetry')
    renderTabs()
    expect(selected('Telemetry')).toBe('true')
    expect(selected('Reconciliation')).toBe('false')
  })

  it('falls back to the first tab when ?tab= is absent', () => {
    setSearch('')
    renderTabs()
    expect(selected('Reconciliation')).toBe('true')
  })

  it('falls back to the first tab when ?tab= matches no label', () => {
    setSearch('?tab=does-not-exist')
    renderTabs()
    expect(selected('Reconciliation')).toBe('true')
  })
})

// The address follows the reader: choosing a tab REPLACES ?tab=<label> in the current entry, so a
// copied link reopens that tab and a same-page navigation (the range chips) keeps it.
describe('Tabs — the address names the open tab', () => {
  afterEach(() => {
    cleanup()
    vi.restoreAllMocks()
  })

  it('writes ?tab=<label> on a tab change, keeping the other params, with no new history entry', () => {
    setSearch('?range=24h')
    const replace = vi.spyOn(window.history, 'replaceState')
    const push = vi.spyOn(window.history, 'pushState')
    renderTabs()
    fireEvent.click(screen.getByRole('tab', { name: 'Telemetry' }))
    expect(replace).toHaveBeenCalledTimes(1)
    expect(replace.mock.calls[0][2]).toBe('/observability?range=24h&tab=Telemetry')
    expect(push).not.toHaveBeenCalled()
  })

  it('does nothing when the address already names that tab', () => {
    setSearch('?tab=Telemetry')
    const replace = vi.spyOn(window.history, 'replaceState')
    renderTabs()
    fireEvent.click(screen.getByRole('tab', { name: 'Telemetry' }))
    expect(replace).not.toHaveBeenCalled()
  })
})

describe('Tabs — a stable key for ?tab=', () => {
  afterEach(cleanup)

  const keyed: TabsWidgetData = {
    allowedResources: ['cols'],
    items: [
      { key: 'traces', label: 'Tracce', resourceRefId: 'a' },
      { key: 'telemetry', label: 'Telemetria', resourceRefId: 'b' },
    ],
  }
  const open = () => render(<Tabs resourcesRefs={{ items: [] }} uid='k' widgetData={keyed} />)

  it('an English link opens the same tab when the labels are Italian', () => {
    setSearch('?tab=Telemetry')
    open()
    expect(selected('Telemetria')).toBe('true')
    expect(selected('Tracce')).toBe('false')
  })

  it('the label the viewer reads and the resource id still name the tab', () => {
    setSearch('?tab=Telemetria')
    open()
    expect(selected('Telemetria')).toBe('true')
    cleanup()
    setSearch('?tab=a')
    open()
    expect(selected('Tracce')).toBe('true')
  })

  it('choosing a tab writes its key, not its label, into the address', () => {
    setSearch('')
    const replace = vi.spyOn(window.history, 'replaceState').mockImplementation(() => undefined)
    open()
    fireEvent.click(screen.getByRole('tab', { name: 'Telemetria' }))
    expect(replace).toHaveBeenCalledTimes(1)
    expect(String(replace.mock.calls[0][2])).toContain('tab=telemetry')
    replace.mockRestore()
  })

  it('a tab without a key still writes its label, as before', () => {
    setSearch('')
    const replace = vi.spyOn(window.history, 'replaceState').mockImplementation(() => undefined)
    render(<Tabs resourcesRefs={{ items: [] }} uid='n' widgetData={widgetData} />)
    fireEvent.click(screen.getByRole('tab', { name: 'Telemetry' }))
    expect(String(replace.mock.calls[0][2])).toContain('tab=Telemetry')
    replace.mockRestore()
  })
})
