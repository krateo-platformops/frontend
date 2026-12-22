// @vitest-environment jsdom
/**
 * Two defaulted, URL-bound Selects side by side must settle. Each Select stands for `<queryParam>=<default>` on the page and every
 * widget except itself reads with it, so each one's read takes the OTHER's default. The renderer draws a loading state for a widget whose
 * read changed and has no answer for the new key yet, which unmounts the Select, and a Select that takes its default back when it
 * unmounts changes the other's read in turn: the two unmounted each other without end (a read begun and cancelled at each turn: 12,405
 * /call in a few seconds on the page of costs, which has a month Select with a default from its answer beside a range Select with 1d).
 * A default stays while its widget is only being reloaded (context/PageDefaultsContext), and every widget is read a few times at most.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// By the folder, as the app does: imported by its file, the cycle WidgetRenderer > RefChild > WidgetRenderer leaves RefChild without it.
import WidgetRenderer from '../../components/WidgetRenderer'
import { PageRootProvider } from '../../context/PageRootContext'
import CardModule from '../Card'
import FlexModule from '../Flex'
import PageHeaderModule from '../PageHeader'
import ParagraphModule from '../Paragraph'
import { registerWidget } from '../registry'
import RowModule from '../Row'
import StatisticModule from '../Statistic'
import type { WidgetModule } from '../widget-module'

import SelectModule from './index'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }))

registerWidget(SelectModule as unknown as WidgetModule<unknown>)
registerWidget(FlexModule as unknown as WidgetModule<unknown>)
registerWidget(CardModule as unknown as WidgetModule<unknown>)
registerWidget(PageHeaderModule as unknown as WidgetModule<unknown>)
registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)
registerWidget(RowModule as unknown as WidgetModule<unknown>)
registerWidget(StatisticModule as unknown as WidgetModule<unknown>)

const call = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=tenant-a`
const flex = (name: string, children: Array<[resource: string, name: string]>) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: { name, namespace: 'tenant-a' },
  status: {
    resourcesRefs: { items: children.map(([resource, id]) => ({ allowed: true, id, path: call(resource, id), verb: 'GET' })) },
    widgetData: { allowedResources: ['flexes', 'paragraphs', 'selects'], items: children.map(([, id]) => ({ resourceRefId: id })), wrap: true },
  },
})
const select = (queryParam: string, value: string, label: string) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Select',
  metadata: { name: queryParam, namespace: 'tenant-a' },
  status: { resourcesRefs: { items: [] }, widgetData: { defaultValue: value, name: queryParam, options: [{ label, value }], queryParam } },
})
const SELECTS = { month: select('month', '2026-12', 'December 2026'), range: select('range', '1d', 'Last day') }
const ONE_CONTAINER = { ...SELECTS, filters: flex('filters', [['selects', 'month'], ['selects', 'range']]), page: flex('page', [['flexes', 'filters']]) }
const TWO_CONTAINERS = { ...SELECTS, left: flex('left', [['selects', 'month']]), page: flex('page', [['flexes', 'left'], ['flexes', 'right']]), right: flex('right', [['selects', 'range']]) }

// A slow, abort-aware fetch, like the browser's: a read that loses its observer is cancelled and never settles.
type Body = object | ((extras: Record<string, unknown>) => object)
const extrasOf = (input: string): Record<string, unknown> => {
  const raw = new URL(input).searchParams.get('extras')
  return raw ? JSON.parse(raw) as Record<string, unknown> : {}
}
const answerFrom = (bodies: Record<string, Body>, after: (name: string) => number) => (input: string, init?: RequestInit): Promise<Response> => new Promise((resolve, reject) => {
  const name = new URL(input).searchParams.get('name') ?? ''
  const made = bodies[name]
  const body = typeof made === 'function' ? (made as (extras: Record<string, unknown>) => object)(extrasOf(input)) : made
  const timer = setTimeout(() => {
    resolve(new Response(JSON.stringify(body ?? {}), { headers: { 'Content-Type': 'application/json' }, status: body ? 200 : 404 }))
  }, after(name))
  init?.signal?.addEventListener('abort', () => {
    clearTimeout(timer)
    reject(new DOMException('aborted', 'AbortError'))
  })
})
const fetchMock = vi.fn()
beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup() })

const readsOf = (name: string) => fetchMock.mock.calls.map(([input]) => new URL(input as string)).filter((url) => url.searchParams.get('name') === name).length

const draw = (bodies: Record<string, Body>, ms: number | ((name: string) => number)) => {
  fetchMock.mockImplementation(answerFrom(bodies, typeof ms === 'number' ? () => ms : ms))
  const { container } = render(
    <MemoryRouter initialEntries={['/costs']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
        <PageRootProvider endpoint={call('flexes', 'page')}>
          <WidgetRenderer widgetEndpoint={call('flexes', 'page')} />
        </PageRootProvider>
      </QueryClientProvider>
    </MemoryRouter>,
  )
  return container
}
const shownIn = (container: HTMLElement) => [...container.querySelectorAll('.ant-select-content')].map((node) => node.textContent)

describe.each([['in one container', ONE_CONTAINER], ['in sibling containers', TWO_CONTAINERS]] as const)('two defaulted Selects %s', (_where, bodies) => {
  // Every answer at the same speed, and slower: the page settles with both drawn, each widget read once with nothing and once with the
  // other Select's default at most, whatever the speed of the answers.
  it.each([0, 50, 700, 3000])('settles when every answer takes %i ms', async (ms) => {
    const container = draw(bodies, ms)
    await waitFor(() => { expect(shownIn(container)).toEqual(['December 2026', 'Last day']) }, { timeout: ms * 8 + 4000 })
    await new Promise((resolve) => { setTimeout(resolve, ms * 3 + 1500) })
    expect(shownIn(container)).toEqual(['December 2026', 'Last day'])
    expect(readsOf('page')).toBe(1)
    expect(readsOf('month')).toBeLessThanOrEqual(2)
    expect(readsOf('range')).toBeLessThanOrEqual(2)
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(10)
  }, 40_000)
})

describe.each([['in one container', ONE_CONTAINER], ['in sibling containers', TWO_CONTAINERS]] as const)('two defaulted Selects %s, answers in every order', (_where, bodies) => {
  // The three answers arrive in every one of the six orders.
  const ORDERS: Array<[string, Record<string, number>]> = [
    ['month, page, range', { month: 0, page: 400, range: 800 }],
    ['month, range, page', { month: 0, page: 800, range: 400 }],
    ['page, month, range', { month: 400, page: 0, range: 800 }],
    ['page, range, month', { month: 800, page: 0, range: 400 }],
    ['range, month, page', { month: 400, page: 800, range: 0 }],
    ['range, page, month', { month: 800, page: 400, range: 0 }],
  ]
  it.each(ORDERS)('%s', async (_order, ms) => {
    const container = draw(bodies, (name) => ms[name] ?? 0)
    await waitFor(() => { expect(shownIn(container)).toEqual(['December 2026', 'Last day']) }, { timeout: 8000 })
    await new Promise((resolve) => { setTimeout(resolve, 2500) })
    expect(shownIn(container)).toEqual(['December 2026', 'Last day'])
    expect(readsOf('page')).toBe(1)
    expect(readsOf('month')).toBeLessThanOrEqual(2)
    expect(readsOf('range')).toBeLessThanOrEqual(2)
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(10)
  }, 40_000)
})

describe.each([['in one container', ONE_CONTAINER], ['in sibling containers', TWO_CONTAINERS]] as const)('presets that depend on each other %s', (_where, bodies) => {
  // The range Select's own answer names another default when the month is on the page (a cascade, as a range that depends on the month
  // would): it must settle on that other default, not loop between the two.
  const cascaded = { ...SELECTS.range, status: { ...SELECTS.range.status, widgetData: { ...SELECTS.range.status.widgetData, defaultValue: '7d', options: [{ label: 'Last day', value: '1d' }, { label: 'Last 7 days', value: '7d' }] } } }
  const both = { ...bodies, range: (extras: Record<string, unknown>) => (extras.month ? cascaded : SELECTS.range) }
  it.each([0, 700])('settles on the cascaded default when every answer takes %i ms', async (ms) => {
    const container = draw(both, ms)
    await waitFor(() => { expect(shownIn(container)).toEqual(['December 2026', 'Last 7 days']) }, { timeout: ms * 10 + 5000 })
    await new Promise((resolve) => { setTimeout(resolve, ms * 3 + 1500) })
    expect(shownIn(container)).toEqual(['December 2026', 'Last 7 days'])
    expect(readsOf('page')).toBe(1)
    expect(readsOf('month')).toBeLessThanOrEqual(3)
    expect(readsOf('range')).toBeLessThanOrEqual(3)
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(12)
  }, 40_000)
})

describe('a default goes when its container answers without the widget', () => {
  // A note beside the filters reads with the page's defaults (its own read is the instrument). With both Selects in the filters its read
  // carries month and range; when the filters' answer no longer lists the month Select, the month default is withdrawn and the note
  // reads again with the range only.
  const note = { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Paragraph', metadata: { name: 'note', namespace: 'tenant-a' }, status: { resourcesRefs: { items: [] }, widgetData: { text: 'note' } } }
  let monthListed = true
  const dropMonth = () => { monthListed = false }
  const bodies: Record<string, Body> = {
    ...SELECTS,
    filters: () => flex('filters', monthListed ? [['selects', 'month'], ['selects', 'range']] : [['selects', 'range']]),
    note,
    page: flex('page', [['flexes', 'filters'], ['paragraphs', 'note']]),
  }
  const lastNoteExtras = () => {
    const urls = fetchMock.mock.calls.map(([input]) => new URL(input as string)).filter((url) => url.searchParams.get('name') === 'note')
    return extrasOf(urls.at(-1)?.toString() ?? '')
  }

  it('withdraws the month default once the filters answer without the month Select', async () => {
    fetchMock.mockImplementation(answerFrom(bodies, () => 0))
    const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
    render(
      <MemoryRouter initialEntries={['/costs']}>
        <QueryClientProvider client={client}>
          <PageRootProvider endpoint={call('flexes', 'page')}>
            <WidgetRenderer widgetEndpoint={call('flexes', 'page')} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(lastNoteExtras()).toMatchObject({ month: '2026-12', range: '1d' }) })
    dropMonth()
    await client.invalidateQueries()
    await waitFor(() => {
      expect(lastNoteExtras()).toMatchObject({ range: '1d' })
      expect(lastNoteExtras()).not.toHaveProperty('month')
    }, { timeout: 5000 })
  }, 40_000)
})
