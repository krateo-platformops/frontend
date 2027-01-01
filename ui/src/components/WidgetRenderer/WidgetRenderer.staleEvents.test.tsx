// @vitest-environment jsdom
/**
 * When a part is said to be possibly out of date, from the answer's headers to the page's line, through the real read: a part is read once,
 * again when the live refresh says so, and again on Try again. Nothing else reads it. Only the stream is a stand-in: `refresh(name)` calls
 * what the stream calls on an event for that part (hooks/useWidgetLiveRefresh).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, renderHook, screen, within } from '@testing-library/react'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageRootProvider } from '../../context/PageRootContext'
import { useWidgetQuery } from '../../hooks/useWidgetQuery'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import FlexModule from '../../widgets/Flex'
import ParagraphModule from '../../widgets/Paragraph'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const stream = vi.hoisted(() => new Map<string, () => unknown>())
const nameIn = (address: string): string => /[?&]name=([^&"]+)/.exec(address)?.[1] ?? ''

vi.mock('../../hooks/useWidgetLiveRefresh', () => ({
  useWidgetLiveRefresh: (widgetId: string, _entry: unknown, refetch: () => unknown) => { stream.set(/[?&]name=([^&"]+)/.exec(widgetId)?.[1] ?? '', refetch) },
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))

registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)
registerWidget(FlexModule as unknown as WidgetModule<unknown>)

const endpointOf = (name: string) => `/call?resource=${name === 'box' ? 'flexes' : 'paragraphs'}&apiVersion=widgets.templates.krateo.io/v1beta1&name=${name}&namespace=ns`

const FRESH = { 'X-Snowplow-Refresh-Digest': 'v1.0a8f', 'X-Snowplow-Refresh-Key': 'k1', 'X-Snowplow-Serve-Outcome': 'fresh' }
const OLD = { ...FRESH, 'X-Snowplow-Refresh-Digest': 'v1.0a8f.old', 'X-Snowplow-Serve-Outcome': 'stale' }

/** The headers of the next answer of a part (`name`), or of one page of it (`name/page`); one not named is fresh. */
const said = new Map<string, Record<string, string>>()
const reads = new Map<string, number>()
const readsOf = (name: string) => reads.get(name) ?? 0

const answer = (address: string): Promise<Response> => {
  const name = nameIn(address)
  reads.set(name, readsOf(name) + 1)
  const widgetData = name === 'box' ? { allowedResources: ['paragraphs'], items: [{ resourceRefId: 'a' }, { resourceRefId: 'b' }], vertical: true } : { text: `text of ${name}` }
  const items = name === 'box' ? ['a', 'b'].map((id) => ({ allowed: true, id, path: endpointOf(id), payload: {}, verb: 'GET' })) : []
  const page = /[?&]page=(\d+)/.exec(address)?.[1]
  return Promise.resolve(new Response(
    JSON.stringify({ apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: name === 'box' ? 'Flex' : 'Paragraph', metadata: { annotations: {}, name, namespace: 'ns', uid: `uid-${name}` }, spec: { widgetData }, status: { resourcesRefs: { items }, widgetData } }),
    { headers: { 'Content-Type': 'application/json', ...(said.get(page ? `${name}/${page}` : name) ?? FRESH) }, status: 200 },
  ))
}

const pass = async (ms: number) => {
  await act(async () => { await vi.advanceTimersByTimeAsync(ms) })
}
const refresh = async (name: string) => {
  const refetch = stream.get(name)
  if (!refetch) { throw new Error(`${name} is not on the stream`) }
  await act(async () => {
    void refetch()
    await vi.advanceTimersByTimeAsync(20)
  })
}
const lines = () => screen.queryAllByRole('status')
const ONE = 'One part shown here may be out of date'
const SOME = 'Some parts shown here may be out of date'

// As in the app (App.tsx): an answer is not read again within 30 s only because it is shown again.
const client = () => new QueryClient({ defaultOptions: { queries: { refetchOnWindowFocus: false, retry: false, staleTime: 30_000 } } })
let queries = client()
const Around = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queries}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>{children}</WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>
)

const open = async () => {
  render(<Around><PageRootProvider endpoint={endpointOf('box')}><WidgetRenderer widgetEndpoint={endpointOf('box')} /></PageRootProvider></Around>)
  await pass(100)
  expect(screen.getByText('text of a')).not.toBeNull()
  expect(screen.getByText('text of b')).not.toBeNull()
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => answer(input instanceof Request ? input.url : String(input))))
  queries = client()
  stream.clear()
  said.clear()
  reads.clear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('a part and the answers it gets', () => {
  it('an answer whose digest ends in `.old` is said at once, stays while it is the last one, and nothing is read for it', async () => {
    await open()
    expect(lines()).toHaveLength(0)
    said.set('a', OLD)
    await refresh('a')
    expect(lines()).toHaveLength(1)

    await pass(10 * 60_000)
    expect(lines()).toHaveLength(1)
    expect(lines()[0].textContent).toContain(ONE)
    expect([readsOf('a'), readsOf('b'), readsOf('box')]).toEqual([2, 1, 1])
  })

  it('the outcome `stale` without the ending, and no refresh after it: nothing is ever said', async () => {
    said.set('a', { ...FRESH, 'X-Snowplow-Serve-Outcome': 'stale' })
    await open()
    await pass(10 * 60_000)
    expect(lines()).toHaveLength(0)
    expect(readsOf('a')).toBe(1)
  })

  it('the next answer without the ending takes the part out of the line at once, and the last one takes the line away', async () => {
    said.set('a', OLD)
    said.set('b', OLD)
    await open()
    expect(lines()[0].textContent).toContain(SOME)

    said.set('a', FRESH)
    await refresh('a')
    expect(lines()).toHaveLength(1)
    expect(lines()[0].textContent).toContain(ONE)

    said.set('b', FRESH)
    await refresh('b')
    expect(lines()).toHaveLength(0)
    expect(screen.queryByTitle(/^May be out of date/)).toBeNull()
  })

  it('no refresh ever comes: Try again reads the part once, and its fresh answer ends the line', async () => {
    said.set('a', OLD)
    await open()
    said.set('a', FRESH)
    expect(lines()).toHaveLength(1)
    await act(async () => {
      fireEvent.click(within(lines()[0]).getByRole('button'))
      await vi.advanceTimersByTimeAsync(20)
    })
    expect([readsOf('a'), readsOf('b')]).toEqual([2, 1])
    expect(lines()).toHaveLength(0)
  })

  it.each<[string, Record<string, string>]>([['no header at all', {}], ['no key', { 'X-Snowplow-Refresh-Digest': 'v1.0a8f.old' }], ['no digest', { 'X-Snowplow-Refresh-Key': 'k1' }]])('answers with %s say nothing, and fail nothing', async (_case, headers) => {
    for (const name of ['a', 'b', 'box']) { said.set(name, headers) }
    await open()
    await refresh('a')
    await pass(60_000)
    expect(lines()).toHaveLength(0)
    expect(screen.getByText('text of a')).not.toBeNull()
  })
})

describe('a list shown page by page', () => {
  const paged = `${endpointOf('rows')}&page=1&perPage=2`

  it('is what the answer of the page shown says, whichever page that is', async () => {
    said.set('rows/1', OLD)
    const { result } = renderHook(() => useWidgetQuery(paged), { wrapper: Around })
    await pass(100)
    expect(result.current.queryResult.data?.mayBeOld).toBe(true)

    act(() => { result.current.serverPagination?.setPage(2) })
    await pass(100)
    expect(result.current.queryResult.isPlaceholderData).toBe(false)
    expect(result.current.queryResult.data?.mayBeOld).toBeUndefined()

    said.set('rows/3', OLD)
    act(() => { result.current.serverPagination?.setPage(3) })
    await pass(100)
    expect(result.current.queryResult.data?.mayBeOld).toBe(true)
    expect(readsOf('rows')).toBe(3)
  })

  const toPageTwoAndBack = async () => {
    const { result } = renderHook(() => useWidgetQuery(paged), { wrapper: Around })
    await pass(100)
    act(() => { result.current.serverPagination?.setPage(2) })
    await pass(100)
    expect(readsOf('rows')).toBe(2)
    const back = async () => {
      act(() => { result.current.serverPagination?.setPage(1) })
      await pass(100)
    }
    return { back, result }
  }

  it('a page that may be out of date is read once when it is shown again, and its new answer ends it', async () => {
    said.set('rows/1', OLD)
    const { back, result } = await toPageTwoAndBack()
    said.set('rows/1', FRESH)
    await back()
    expect(readsOf('rows')).toBe(3)
    expect(result.current.queryResult.data?.mayBeOld).toBeUndefined()
    await pass(10 * 60_000)
    expect(readsOf('rows')).toBe(3)
  })

  it('one whose new answer says the same stays marked, and is not read over and over', async () => {
    said.set('rows/1', OLD)
    const { back, result } = await toPageTwoAndBack()
    await back()
    await pass(10 * 60_000)
    expect(readsOf('rows')).toBe(3)
    expect(result.current.queryResult.data?.mayBeOld).toBe(true)
  })

  it('a page whose answer says nothing of the kind is not read when it is shown again', async () => {
    const { back, result } = await toPageTwoAndBack()
    await back()
    expect(readsOf('rows')).toBe(2)
    expect(result.current.queryResult.data?.mayBeOld).toBeUndefined()
  })

  it('a list left on page two and opened again on a page that may be out of date reads that page once', async () => {
    said.set('rows/1', OLD)
    await toPageTwoAndBack()
    cleanup()
    said.set('rows/1', FRESH)
    const { result } = renderHook(() => useWidgetQuery(paged), { wrapper: Around })
    await pass(100)
    expect(readsOf('rows')).toBe(3)
    expect(result.current.queryResult.data?.mayBeOld).toBeUndefined()
  })
})
