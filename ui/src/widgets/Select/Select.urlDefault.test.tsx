// @vitest-environment jsdom
/**
 * A URL-bound Select (`queryParam`) honours `defaultValue`: while the address lacks its param it SHOWS
 * the default, and the page's widgets read with `<queryParam>=<default>` in their extras as if the
 * address carried it (context/PageDefaultsContext, hooks/useWidgetQuery). Nothing is written to the
 * address until a person picks; clearing says "all" with `*` so it does not snap back to the default.
 *
 * The readers here are real `useWidgetQuery` hooks against a stubbed fetch, so what is asserted is
 * what a widget on the page would send to snowplow.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageDefaultsReset } from '../../context/PageDefaultsContext'
import { PageRootProvider } from '../../context/PageRootContext'
import { RenderChainProvider } from '../../context/RenderChainContext'
import { buildExtrasParam, useWidgetQuery } from '../../hooks/useWidgetQuery'

import Select, { type SelectWidgetData } from './Select'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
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

const NO_REFS = { items: [] }
const SIBLING = '/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=usage&namespace=krateo-system'
const OWN = '/call?resource=selects&apiVersion=widgets.templates.krateo.io/v1beta1&name=month&namespace=krateo-system'

const fetchMock = vi.fn((_input: string): Promise<Response> => Promise.resolve(new Response(JSON.stringify({ kind: 'Table', status: { widgetData: {} } }), { headers: { 'Content-Type': 'application/json' }, status: 200 })))
beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup() })

/** The `extras` each read of `name` sent, in order. */
const extrasOf = (name: string): Array<Record<string, unknown>> => fetchMock.mock.calls
  .map(([input]) => new URL(input))
  .filter((url) => url.searchParams.get('name') === name)
  .map((url) => JSON.parse(url.searchParams.get('extras') ?? '{}') as Record<string, unknown>)

/** A widget on the page that reads: the sibling the month Select filters, or the Select's own read. */
const Reader = ({ endpoint }: { endpoint: string }) => {
  useWidgetQuery(endpoint)
  return null
}
const Where = () => <span data-testid='search'>{useLocation().search}</span>

const widgetData = (extra: Partial<SelectWidgetData> = {}): SelectWidgetData => ({
  allowClear: true,
  defaultValue: '2026-12',
  name: 'month',
  options: [{ label: 'December 2026', value: '2026-12' }, { label: 'November 2026', value: '2026-11' }],
  placeholder: 'All months',
  queryParam: 'month',
  ...extra,
})

const page = (url: string, data: SelectWidgetData, extras?: ReactNode) => render(
  <MemoryRouter initialEntries={[url]}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
      <PageRootProvider endpoint='/call?page'>
        {/* As the app renders it: inside the render chain of its own endpoint (WidgetRenderer). */}
        <RenderChainProvider endpoint={OWN}><Select resourcesRefs={NO_REFS} uid='u' widgetData={data} /></RenderChainProvider>
        <Reader endpoint={OWN} />
        <Reader endpoint={SIBLING} />
        {extras}
      </PageRootProvider>
      <Where />
    </QueryClientProvider>
  </MemoryRouter>,
)

const shown = (container: HTMLElement) => container.querySelector('.ant-select-content')?.textContent ?? ''
const clear = (container: HTMLElement) => { fireEvent.click(container.querySelector('.ant-select-clear') as HTMLElement) }

describe('a URL-bound Select with a defaultValue', () => {
  it('shows the default when the address has no param, and the page reads with it; the address stays clean', async () => {
    const { container } = page('/usage', widgetData())
    expect(shown(container)).toBe('December 2026')
    // The sibling ends up carrying month=2026-12; the Select's own read never does (its default came
    // from that read; see Select.pageDefaultSelfLoop.test.tsx) …
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-12' }) })
    expect(extrasOf('month').at(-1)).not.toMatchObject({ month: '2026-12' })
    // … after one read without it (the widgets read before the Select registered), and one with it: no loop.
    await new Promise((resolve) => { setTimeout(resolve, 300) })
    expect(extrasOf('usage').map((extras) => extras.month)).toEqual([undefined, '2026-12'])
    expect(extrasOf('month').map((extras) => extras.month)).toEqual([undefined])
    expect(extrasOf('month').map((extras) => extras.month)).not.toContain('2026-12')
    expect(screen.getByTestId('search').textContent).toBe('')
  })

  it('an explicit param wins over the default, in the display and in the extras, with nothing registered', async () => {
    const { container } = page('/usage?month=2026-11', widgetData())
    expect(shown(container)).toBe('November 2026')
    await waitFor(() => { expect(extrasOf('usage')).toHaveLength(1) })
    await new Promise((resolve) => { setTimeout(resolve, 300) })
    expect(extrasOf('usage')).toEqual([expect.objectContaining({ month: '2026-11' })])
    expect(extrasOf('month')).toEqual([expect.objectContaining({ month: '2026-11' })])
  })

  it('clearing writes the explicit "all" (`*`): it does not snap back to the default, and the page reads `*`', async () => {
    const { container } = page('/usage', widgetData())
    expect(shown(container)).toBe('December 2026')
    act(() => { clear(container) })
    await waitFor(() => { expect(screen.getByTestId('search').textContent).toBe('?month=*') })
    expect(container.querySelector('.ant-select-content-has-value')).toBeNull()
    expect(container.querySelector('.ant-select-placeholder')?.textContent).toBe('All months')
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '*' }) })
  })

  it('picking an option writes it to the address, as before', async () => {
    const { container } = page('/usage', widgetData())
    fireEvent.mouseDown(container.querySelector('.ant-select') as HTMLElement)
    fireEvent.click(await screen.findByText('November 2026', { selector: '.ant-select-item-option-content' }))
    await waitFor(() => { expect(screen.getByTestId('search').textContent).toBe('?month=2026-11') })
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-11' }) })
  })

  it('stops standing for the default when the address gains the param', async () => {
    const GainsParam = () => {
      const location = useLocation()
      return <a data-testid='go' href={`${location.pathname}?month=2026-11`}>go</a>
    }
    const { container } = page('/usage', widgetData(), <GainsParam />)
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-12' }) })
    // Choose November: the URL now carries it, the default is unregistered, the extras follow the URL.
    fireEvent.mouseDown(container.querySelector('.ant-select') as HTMLElement)
    fireEvent.click(await screen.findByText('November 2026', { selector: '.ant-select-item-option-content' }))
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-11' }) })
    // Clearing back to "all" writes `*`: the default is NOT reinstated.
    act(() => { clear(container) })
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '*' }) })
  })
})

describe('a URL-bound Select with no defaultValue', () => {
  it('behaves as it always did: no default in the extras, and clearing deletes the param', async () => {
    const { container } = page('/usage?month=2026-11', widgetData({ defaultValue: undefined }))
    expect(shown(container)).toBe('November 2026')
    act(() => { clear(container) })
    await waitFor(() => { expect(screen.getByTestId('search').textContent).toBe('') })
    await waitFor(() => { expect(extrasOf('usage').at(-1)).not.toHaveProperty('month') })
  })

  it('with no param and no default there is no month anywhere, and one read per widget', async () => {
    page('/usage', widgetData({ defaultValue: undefined }))
    await waitFor(() => { expect(extrasOf('usage')).toHaveLength(1) })
    await new Promise((resolve) => { setTimeout(resolve, 300) })
    expect(extrasOf('usage').map((extras) => extras.month)).toEqual([undefined])
  })
})

describe('the registry is scoped', () => {
  it('a Select in a drawer (a reset) does not feed the page\'s widgets', async () => {
    render(
      <MemoryRouter initialEntries={['/usage']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint='/call?page'>
            <PageDefaultsReset><Select resourcesRefs={NO_REFS} uid='u' widgetData={widgetData()} /></PageDefaultsReset>
            <Reader endpoint={SIBLING} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(extrasOf('usage')).toHaveLength(1) })
    await new Promise((resolve) => { setTimeout(resolve, 300) })
    expect(extrasOf('usage').map((extras) => extras.month)).toEqual([undefined])
  })

  it('another page root\'s Select does not feed this page\'s widgets', async () => {
    render(
      <MemoryRouter initialEntries={['/usage']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint='/call?one'><Select resourcesRefs={NO_REFS} uid='u' widgetData={widgetData()} /></PageRootProvider>
          <PageRootProvider endpoint='/call?two'><Reader endpoint={SIBLING} /></PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(extrasOf('usage')).toHaveLength(1) })
    await new Promise((resolve) => { setTimeout(resolve, 300) })
    expect(extrasOf('usage').map((extras) => extras.month)).toEqual([undefined])
  })

  it('the default STAYS when the Select only unmounts: its widget may be being reloaded (it goes when the container answers without it or the page changes)', async () => {
    // A Select that unmounts with no container to say it is gone keeps its default registered: the same unmount happens while a widget
    // is reloaded, and taking the default back then made two defaulted Selects unmount each other without end (Select.twoPresets.test.tsx).
    const view = render(
      <MemoryRouter initialEntries={['/usage']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint='/call?page'>
            <Select resourcesRefs={NO_REFS} uid='u' widgetData={widgetData()} />
            <Reader endpoint={SIBLING} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-12' }) })
    view.rerender(
      <MemoryRouter initialEntries={['/usage']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint='/call?page'>
            <Reader endpoint={SIBLING} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await new Promise((resolve) => { setTimeout(resolve, 300) })
    expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-12' })
  })
})

describe('a page with no defaulted Select is byte-identical to before', () => {
  it('buildExtrasParam with no page defaults, or an empty set, is the same string', () => {
    const search = new URLSearchParams('range=24h&q=x')
    const route = { name: 'a', namespace: 'b' }
    const before = buildExtrasParam(search, route, 'Jordan', 'jordan', true)
    expect(buildExtrasParam(search, route, 'Jordan', 'jordan', true, undefined, undefined, {})).toBe(before)
  })

  it('a widget under a page root with nothing registered sends the extras it sends outside any page', async () => {
    const mount = (inPage: boolean) => render(
      <MemoryRouter initialEntries={['/usage?range=24h']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          {inPage ? <PageRootProvider endpoint='/call?page'><Reader endpoint={SIBLING} /></PageRootProvider> : <Reader endpoint={SIBLING} />}
        </QueryClientProvider>
      </MemoryRouter>,
    )
    mount(false)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    const bare = fetchMock.mock.calls[0]?.[0]
    cleanup()
    fetchMock.mockClear()
    mount(true)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    expect(fetchMock.mock.calls[0]?.[0]).toBe(bare)
  })
})
