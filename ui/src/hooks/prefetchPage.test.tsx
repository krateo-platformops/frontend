// @vitest-environment jsdom
/**
 * The page root's read started by the route (prefetchPage.ts), before any WidgetPage exists.
 *
 * Three things are pinned: the key is byte-identical to the one useWidgetQuery uses for the same page
 * (so the page, once mounted, makes no read of its own); the cascade runs through every level with NO
 * observer on anything (the observer-based "wanted" stopped it after one level); and it stops, with no
 * timer, once the address no longer shows the page.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useWidgetTransport } from '../transport/widgetTransport'

import { prefetchPage } from './prefetchPage'
import { buildExtrasParam, useWidgetQuery } from './useWidgetQuery'
import { widgetQueryKey } from './widgetRequest'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

const api = 'widgets.templates.krateo.io/v1beta1'
const endpoint = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=krateo-system`
const refTo = (id: string, resource: string, name: string) => ({ allowed: true, id, path: endpoint(resource, name), payload: {}, verb: 'GET' })
const PAGE = endpoint('flexes', 'page')
const PAGE_KEY = widgetQueryKey(PAGE, '{"q":"x"}')

const flex = (name: string, child: ReturnType<typeof refTo>) => ({
  kind: 'Flex',
  metadata: { name },
  status: { resourcesRefs: { items: [child] }, widgetData: { allowedResources: ['flexes', 'paragraphs'], items: [{ resourceRefId: child.id }] } },
})
const answers: Record<string, unknown> = {
  leaf: { kind: 'Paragraph', metadata: { name: 'leaf' }, status: { widgetData: { text: 'hi' } } },
  mid: flex('mid', refTo('l', 'paragraphs', 'leaf')),
  page: flex('page', refTo('m', 'flexes', 'mid')),
}

const reads: string[] = []
let held: Record<string, () => void> = {}
let holdPage = false
const fetchMock = vi.fn()
beforeEach(() => {
  reads.length = 0
  held = {}
  fetchMock.mockReset().mockImplementation(async (url: string) => {
    const name = new URL(url).searchParams.get('name') ?? ''
    reads.push(name)
    if (name === 'page' && held.page === undefined && holdPage) {
      await new Promise<void>((resolve) => { held.page = resolve })
    }
    return new Response(JSON.stringify(answers[name] ?? {}), { headers: { 'Content-Type': 'application/json' }, status: 200 })
  })
  holdPage = false
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const at = (client: QueryClient, url: string) => ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={[url]}>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  </MemoryRouter>
)
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })

const start = (queryClient: QueryClient, isWanted: () => boolean) => {
  const transport = renderHook(() => useWidgetTransport()).result.current
  const search = new URLSearchParams('q=x')
  prefetchPage(queryClient, PAGE, {
    baseUrl: 'http://sp.test',
    childExtrasParam: (fragmentExtras) => buildExtrasParam(search, {}, undefined, undefined, false, undefined, fragmentExtras),
    extrasParam: buildExtrasParam(search, {}, undefined, undefined, false),
    fragment: { pairs: new Map() },
    isWanted,
    liveRefresh: false,
    search,
    transport,
  })
}

describe('prefetchPage', () => {
  it('reads every level with no observer anywhere, and the page then mounts on that read', async () => {
    const queryClient = client()
    start(queryClient, () => true)
    await waitFor(() => { expect(reads).toEqual(['page', 'mid', 'leaf']) })

    const page = renderHook(() => useWidgetQuery(PAGE), { wrapper: at(queryClient, '/dashboard?q=x') })
    await waitFor(() => { expect(page.result.current.queryResult.data).toMatchObject({ metadata: { name: 'page' } }) })
    expect(reads, 'the page found its read under its own key: no second one').toEqual(['page', 'mid', 'leaf'])
    expect(queryClient.getQueryCache().findAll().filter(({ queryKey }) => queryKey[1] === PAGE_KEY[1]), 'one entry for the page').toHaveLength(1)
  })

  it('stops, without a timer, once the address no longer shows the page', async () => {
    holdPage = true
    const queryClient = client()
    let wanted = true
    start(queryClient, () => wanted)
    await waitFor(() => { expect(reads).toEqual(['page']) })
    wanted = false
    held.page()
    await waitFor(() => { expect(queryClient.getQueryState(PAGE_KEY)?.status).toBe('success') })
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(reads, 'the page answered, and nothing below it was read for a page that is no longer shown').toEqual(['page'])
  })

  it('does nothing for a paged endpoint, or for a key already known', () => {
    const queryClient = client()
    const transport = renderHook(() => useWidgetTransport()).result.current
    const context = { baseUrl: 'http://sp.test', childExtrasParam: () => '', extrasParam: '', fragment: { pairs: new Map() }, isWanted: () => true, liveRefresh: false, search: new URLSearchParams(), transport }
    prefetchPage(queryClient, `${PAGE}&page=1&perPage=10`, context)
    expect(reads).toEqual([])
    queryClient.setQueryData(widgetQueryKey(PAGE, ''), { pageParams: [], pages: [] })
    prefetchPage(queryClient, PAGE, context)
    expect(reads).toEqual([])
    // the same page spelled with its parameters in another order is the same key: still known
    const reordered = `/call?namespace=krateo-system&name=page&apiVersion=${encodeURIComponent(api)}&resource=flexes`
    prefetchPage(queryClient, reordered, context)
    expect(reads).toEqual([])
  })
})
