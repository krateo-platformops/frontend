// @vitest-environment jsdom
/**
 * A defaulted, URL-bound Select whose `defaultValue` is computed by ITS OWN read (apiRef) must settle.
 * It registers `<queryParam>=<default>` as a page default; page defaults ride in every widget's extras,
 * so unless the registrant leaves its own default out, registering re-keys its own read, the renderer
 * shows the loading state, the Select unmounts, its cleanup unregisters, and the key reverts: a loop.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from '../../components/WidgetRenderer/WidgetRenderer'
import { PageRootProvider } from '../../context/PageRootContext'
import { useRenderChain } from '../../context/RenderChainContext'
import { useWidgetQuery } from '../../hooks/useWidgetQuery'
import { registerWidget } from '../registry'
import type { WidgetModule } from '../widget-module'

import SelectModule from './index'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.stubGlobal('ResizeObserver', class { disconnect = vi.fn(); observe = vi.fn(); unobserve = vi.fn() })
vi.stubGlobal('matchMedia', (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }))

registerWidget(SelectModule as unknown as WidgetModule<unknown>)

// The owner a registrant records is the render chain's innermost endpoint; the read that must leave the
// default out is keyed by the endpoint WidgetRenderer hands useWidgetQuery. The fix rests on those two
// strings being the same one, so a probe widget records the first as WidgetRenderer renders it.
const seenOwners: Array<string | undefined> = []
const ProbeWidget = () => {
  seenOwners.push(useRenderChain().at(-1))
  return null
}
registerWidget({ component: ProbeWidget, kind: 'OwnerProbe' })

const OWN = '/call?resource=selects&apiVersion=widgets.templates.krateo.io/v1beta1&name=month&namespace=krateo-system'
const SIBLING = '/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=usage&namespace=krateo-system'

const selectBody = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Select',
  metadata: { name: 'month', namespace: 'krateo-system' },
  status: {
    resourcesRefs: { items: [] },
    widgetData: {
      defaultValue: '2026-12',
      name: 'month',
      options: [{ label: 'December 2026', value: '2026-12' }, { label: 'November 2026', value: '2026-11' }],
      queryParam: 'month',
    },
  },
}
// A slow, abort-aware fetch, like the browser's: a read that loses its observer is cancelled and never settles.
// The cascading Select (`region`) is a defaulted URL-bound Select of its own, on another param.
const regionBody = { ...selectBody, metadata: { name: 'region', namespace: 'krateo-system' }, status: { ...selectBody.status, widgetData: { ...selectBody.status.widgetData, defaultValue: 'eu', name: 'region', queryParam: 'region' } } }
const fetchMock = vi.fn((input: string, init?: RequestInit): Promise<Response> => new Promise((resolve, reject) => {
  const body = new URL(input).searchParams.get('name') === 'region' ? regionBody : selectBody
  const timer = setTimeout(() => {
    resolve(new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status: 200 }))
  }, 60)
  init?.signal?.addEventListener('abort', () => {
    clearTimeout(timer)
    reject(new DOMException('aborted', 'AbortError'))
  })
}))
beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => { cleanup() })

const extrasOf = (name: string) => fetchMock.mock.calls
  .map(([input]) => new URL(input))
  .filter((url) => url.searchParams.get('name') === name)
  .map((url) => JSON.parse(url.searchParams.get('extras') ?? '{}') as Record<string, unknown>)

const Reader = ({ endpoint }: { endpoint: string }) => {
  useWidgetQuery(endpoint)
  return null
}

const CASCADE = '/call?resource=selects&apiVersion=widgets.templates.krateo.io/v1beta1&name=region&namespace=krateo-system'

const page = (url: string, cascade = false) => render(
  <MemoryRouter initialEntries={[url]}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
      <PageRootProvider endpoint='/call?page'>
        <WidgetRenderer widgetEndpoint={OWN} />
        <Reader endpoint={SIBLING} />
        {cascade && <WidgetRenderer widgetEndpoint={CASCADE} />}
      </PageRootProvider>
    </QueryClientProvider>
  </MemoryRouter>,
)

describe('a defaulted Select whose default comes from its own read', () => {
  it('settles: no self-loop, bounded reads, the sibling still reads with the default', async () => {
    const { container } = page('/usage')
    await waitFor(() => { expect(container.querySelector('.ant-select-content')?.textContent).toBe('December 2026') }, { timeout: 3000 })
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-12' }) })
    await new Promise((resolve) => { setTimeout(resolve, 1000) })
    // The Select is still drawn (not stuck loading) and it read exactly once, without its own default.
    expect(container.querySelector('.ant-select-content')?.textContent).toBe('December 2026')
    expect(extrasOf('month').map((extras) => extras.month)).toEqual([undefined])
    expect(extrasOf('usage').map((extras) => extras.month)).toEqual([undefined, '2026-12'])
    expect(fetchMock.mock.calls.length).toBeLessThanOrEqual(3)
  })

  it('a Select that depends on the month (another widget) still reads with the default', async () => {
    page('/usage', true)
    await waitFor(() => { expect(extrasOf('region').at(-1)).toMatchObject({ month: '2026-12' }) }, { timeout: 3000 })
    await new Promise((resolve) => { setTimeout(resolve, 500) })
    expect(extrasOf('month').every((extras) => extras.month === undefined)).toBe(true)
  })

  it('once the address carries ?month=, the registrant reads with it (the address value is not its own default)', async () => {
    const { container } = page('/usage?month=2026-11')
    await waitFor(() => { expect(container.querySelector('.ant-select-content')).not.toBeNull() }, { timeout: 3000 })
    await new Promise((resolve) => { setTimeout(resolve, 500) })
    expect(extrasOf('month')).toEqual([expect.objectContaining({ month: '2026-11' })])
    expect(extrasOf('usage')).toEqual([expect.objectContaining({ month: '2026-11' })])
  })

  it('the owner a registrant records is the endpoint WidgetRenderer reads with', async () => {
    const PROBE = '/call?resource=probes&apiVersion=widgets.templates.krateo.io/v1beta1&name=probe&namespace=krateo-system'
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(JSON.stringify({ ...selectBody, kind: 'OwnerProbe', metadata: { name: 'probe', namespace: 'krateo-system' } }), { headers: { 'Content-Type': 'application/json' }, status: 200 })))
    seenOwners.length = 0
    render(
      <MemoryRouter initialEntries={['/usage']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <PageRootProvider endpoint='/call?page'>
            <WidgetRenderer widgetEndpoint={PROBE} />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(seenOwners.length).toBeGreaterThan(0) })
    expect(new Set(seenOwners)).toEqual(new Set([PROBE]))
    expect(fetchMock.mock.calls[0]?.[0]).toBe(`http://sp.test${PROBE}`)
  })
})
