// @vitest-environment jsdom
/**
 * The NAV read started outside React (prefetchNav.ts).
 *
 * Pinned: its key is the one the Menu's own `useWidgetQuery` uses at chrome scope (so NAV is read once and
 * the Menu joins it); its answer is handed on in the task that received it, with no component rendered at
 * all; an answer already cached, and a read already in flight (the Menu's observer creates the entry while
 * it renders, before any effect starts a read), both still deliver, once.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WidgetScopeProvider } from '../context/WidgetScopeContext'
import { useWidgetTransport } from '../transport/widgetTransport'
import { TIMING_NAV_ANSWER } from '../utils/userTiming'

import { navQueryKey, prefetchNav } from './prefetchNav'
import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

const NAV = '/call?resource=menus&apiVersion=widgets.templates.krateo.io/v1beta1&name=sidebar-nav&namespace=krateo-system'
const MENU = { kind: 'Menu', metadata: { name: 'sidebar-nav' }, status: { widgetData: { items: [] } } }

const reads: string[] = []
const fetchMock = vi.fn()
beforeEach(() => {
  reads.length = 0
  fetchMock.mockReset().mockImplementation((url: string) => {
    reads.push(new URL(url).searchParams.get('name') ?? '')
    return Promise.resolve(new Response(JSON.stringify(MENU), { headers: { 'Content-Type': 'application/json' }, status: 200 }))
  })
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
const context = (onAnswer: (menu: unknown) => void) => ({
  baseUrl: 'http://sp.test',
  displayName: 'Ada',
  injectIdentity: true,
  liveRefresh: false,
  onAnswer,
  transport: renderHook(() => useWidgetTransport()).result.current,
  username: 'ada',
})
const chromeWrapper = (queryClient: QueryClient) => ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/dashboard?q=x']}>
    <QueryClientProvider client={queryClient}>
      <WidgetScopeProvider scope='chrome'>{children}</WidgetScopeProvider>
    </QueryClientProvider>
  </MemoryRouter>
)

describe('prefetchNav', () => {
  it('hands the answer on with no component rendered, and marks it', async () => {
    const marks = vi.spyOn(performance, 'mark')
    const answered: unknown[] = []
    prefetchNav(client(), NAV, context((menu) => { answered.push(menu) }))
    await waitFor(() => { expect(answered).toHaveLength(1) })
    expect(answered[0]).toMatchObject({ kind: 'Menu' })
    expect(marks).toHaveBeenCalledWith(TIMING_NAV_ANSWER, { detail: { endpoint: NAV } })
  })

  it('reads under the key the Menu uses at chrome scope: one entry, one request, the Menu joins it', async () => {
    const queryClient = client()
    const answered: unknown[] = []
    // The identity here is injected (legacy), so the key carries it: the same inputs the Menu's hook sees.
    localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', user: { displayName: 'Ada', username: 'ada' } }))
    prefetchNav(queryClient, NAV, { ...context((menu) => { answered.push(menu) }), injectIdentity: false })
    const menu = renderHook(() => useWidgetQuery(NAV), { wrapper: chromeWrapper(queryClient) })
    await waitFor(() => { expect(menu.result.current.queryResult.data).toMatchObject({ kind: 'Menu' }) })
    expect(reads, 'NAV is read once').toEqual(['sidebar-nav'])
    const entries = queryClient.getQueryCache().findAll()
    expect(entries).toHaveLength(1)
    expect(entries[0].queryKey).toEqual(navQueryKey(NAV, { displayName: 'Ada', injectIdentity: false, username: 'ada' }))
    expect(answered).toHaveLength(1)
    localStorage.clear()
  })

  it('delivers an answer already cached, at once, and starts no read', () => {
    const queryClient = client()
    const key = navQueryKey(NAV, { displayName: 'Ada', injectIdentity: true, username: 'ada' })
    queryClient.setQueryData(key, { pageParams: [{}], pages: [MENU] })
    const answered: unknown[] = []
    prefetchNav(queryClient, NAV, context((menu) => { answered.push(menu) }))
    expect(answered).toEqual([MENU])
    expect(reads).toEqual([])
  })

  it('delivers once when a read of the key was already in flight under another start', async () => {
    const queryClient = client()
    const key = navQueryKey(NAV, { displayName: 'Ada', injectIdentity: true, username: 'ada' })
    const answered: unknown[] = []
    // Someone else's read of the same key is running: ours joins it, and the settled entry is delivered.
    const slow = () => new Promise((resolve) => {
      setTimeout(() => { resolve(MENU) }, 10)
    })
    const other = queryClient.prefetchInfiniteQuery({ initialPageParam: {}, queryFn: slow, queryKey: key })
    prefetchNav(queryClient, NAV, context((menu) => { answered.push(menu) }))
    await other
    await waitFor(() => { expect(answered).toEqual([MENU]) })
    expect(reads, 'ours started no second read').toEqual([])
  })
})
