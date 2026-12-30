// @vitest-environment jsdom
/**
 * HOW MANY REQUESTS A PART MAKES WHILE ITS READS FAIL. The real renderer, hook, query client and stream manager; the network
 * is the only stand-in and the clock is ours. react-query puts a query without data back to `pending`, without its error, at
 * the start of every read, so a part that was never served must be counted as well as one that was.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RoutesContext, type RoutesContextType } from '../../context/routesContextObject'
import { __resetRefreshEntries, refreshManager } from '../../hooks/refreshSse'
import { resetSnowplowCapabilitiesCache } from '../../hooks/snowplowCapabilities'
import { WidgetTransportProvider, type WidgetTransport } from '../../transport/widgetTransport'

import '../../widgets/load'

import WidgetRenderer from './WidgetRenderer'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: true } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

/** Snowplow says a part may name its key; off for an older one. */
let accepts = true
/** What `/call` answers for the part; `down`: no answer at all; `breaks`: headers, then a body that ends in the middle; `half`: a body that does not end. */
let status: number | 'breaks' | 'down' | 'half' = 200
/** What the part says, and the digest of that. */
let version = 'one'
/** `held` of each list. */
const lists: (string | undefined)[] = []
const reads: number[] = []
let names: string[] = []
let stream: ReadableStreamDefaultController<Uint8Array> | undefined

const answer = (url: string, init?: RequestInit): Promise<Response> => {
  const { pathname } = new URL(url, 'http://sp.test')
  const ACCEPTS: Record<string, string> = accepts ? { 'X-Snowplow-Refreshes-Accepts': 'key' } : {}
  if (pathname.endsWith('/capabilities')) { return Promise.resolve(new Response(JSON.stringify({ capabilities: accepts ? ['refreshes.key'] : [] }), { status: 200 })) }
  if (pathname.endsWith('/refreshes')) {
    const list = JSON.parse(init?.body as string) as { held?: string; key: string }[]
    names = list.map(({ key }) => key)
    lists.push(list[0]?.held)
    return Promise.resolve(new Response(new ReadableStream<Uint8Array>({ start(controller) { stream = controller } }), { headers: ACCEPTS, status: 200 }))
  }
  reads.push(Date.now())
  if (status === 'down') { return Promise.reject(new TypeError('Failed to fetch')) }
  if (typeof status === 'number' && status !== 200) { return Promise.resolve(new Response(JSON.stringify({ code: status, kind: 'Status', status: 'Failure' }), { headers: ACCEPTS, status })) }
  const whole = JSON.stringify({ apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Paragraph', metadata: { name: 'one', uid: 'one' }, spec: {}, status: { resourcesRefs: { items: [] }, widgetData: { text: `content of ${version}` } } })
  const cut = () => new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(new TextEncoder().encode(whole.slice(0, 40)))
      if (status === 'breaks') { controller.error(new TypeError('network error')) }
      init?.signal?.addEventListener('abort', () => { controller.error(init.signal!.reason) })
    },
  })
  return Promise.resolve(new Response(
    status === 200 ? whole : cut(),
    { headers: { ...ACCEPTS, 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': `v1.${version}`, 'X-Snowplow-Refresh-Key': 'key-one' }, status: 200 },
  ))
}
/** An answer takes its time, as in life: at once, the page would never be drawn while a read runs. */
const network = async (url: string, init?: RequestInit): Promise<Response> => {
  await new Promise((resolve) => { setTimeout(resolve, 200) })
  return answer(url, init)
}
const transport = {
  fetch: network,
  identity: 'signed-in',
  live: true,
  onUnauthorized: () => undefined,
  session: { getAccessToken: () => 'test-token', isResumePending: () => false, resume: () => Promise.resolve('resumed'), sessionEnded: () => undefined, signInAgain: () => undefined, subscribeSse: () => () => undefined },
  writes: true,
} as unknown as WidgetTransport

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
const shown = () => document.body.textContent
const tree = (client: QueryClient, drawn: boolean) => (
  <MemoryRouter>
    <RoutesContext.Provider value={{ deniedRoutes: [], menuRoutes: [] } as unknown as RoutesContextType}>
      <QueryClientProvider client={client}>
        <WidgetTransportProvider value={transport}>
          <App>{drawn && <WidgetRenderer widgetEndpoint='/call?resource=paragraphs&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=one&namespace=ns' />}</App>
        </WidgetTransportProvider>
      </QueryClientProvider>
    </RoutesContext.Provider>
  </MemoryRouter>
)
const page = () => {
  // As the portal has it: an answer of the last 30 s is not read again by a page that is opened.
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  const view = render(tree(client, true))
  return { draw: (drawn: boolean) => { view.rerender(tree(client, drawn)) } }
}
const report = (word: string) => { stream?.enqueue(new TextEncoder().encode(`event: refresh\ndata: ${word}\n\n`)) }

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(Math, 'random').mockReturnValue(0)
  status = 200
  accepts = true
  version = 'one'
  resetSnowplowCapabilitiesCache()
  lists.length = 0
  reads.length = 0
  names = []
  stream = undefined
  const noop = () => undefined
  vi.stubGlobal('fetch', network)
  vi.stubGlobal('matchMedia', (media: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media, onchange: null, removeEventListener: noop, removeListener: noop }))
  vi.stubGlobal('ResizeObserver', class {
    disconnect = noop
    observe = noop
    unobserve = noop
  })
  vi.spyOn(console, 'error').mockImplementation(noop)
  vi.spyOn(console, 'warn').mockImplementation(noop)
})
afterEach(() => {
  cleanup()
  refreshManager.reset()
  __resetRefreshEntries()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('three minutes of failing reads', () => {
  it.each([
    ['a part that was served', 200, 503],
    ['a part not served from its first read on', 403, 503],
    ['a part not served from its first read on, no network', 403, 'down'],
  ] as const)('%s: the four of the query, then one after 8, 16, 32 s and one every 40 s', async (_what, first, then) => {
    status = first
    page()
    await pass(3000)
    expect(names).toHaveLength(1)
    expect(reads).toHaveLength(1)

    status = then
    const from = Date.now()
    stream?.enqueue(new TextEncoder().encode(`event: refresh\ndata: ${names[0]} ${names[0]}\n\n`))
    await pass(180_000)
    const at = reads.slice(1).map((time) => Math.round((time - from) / 1000))
    process.stdout.write(`${_what}: requests at ${at.join(', ')} s\n`)
    expect(at).toHaveLength(4 + 5)

    status = 200
    await pass(41_000)
    expect(shown()).toContain('content of one')
    const answered = reads.length
    await pass(120_000)
    expect(reads).toHaveLength(answered)
  }, 30_000)
})

describe('a read that brought no answer', () => {
  it('while snowplow was replaced by one that takes `key`: the part is read once the stream is open again, with no event', async () => {
    accepts = false
    page()
    await pass(3000)
    expect(names).toEqual([undefined])
    status = 503
    report('key-one')
    await pass(20_000)
    expect(reads).toHaveLength(1 + 4)
    expect(shown()).not.toContain('content of one')

    accepts = true
    status = 200
    stream?.close()
    await pass(5000)
    expect(names).toEqual(['key-one'])
    expect(shown()).toContain('content of one')
    expect(reads).toHaveLength(6)
  })

  it('a body that breaks off, on a read that is one of the series: the series goes on', async () => {
    page()
    await pass(3000)
    status = 503
    report('key-one key-one')
    await pass(7000)
    expect(reads).toHaveLength(1 + 4)
    version = 'two'
    status = 'breaks'
    await pass(9000)
    expect(reads).toHaveLength(6)
    status = 200
    await pass(17_000)
    expect(shown()).toContain('content of two')
    expect(reads).toHaveLength(7)
  })

  it('the page is left between headers and body, and opened again: the part is read', async () => {
    const view = page()
    await pass(3000)
    version = 'two'
    status = 'half'
    report('key-one key-one')
    await pass(1000)
    expect(reads).toHaveLength(2)
    view.draw(false)
    await pass(1000)
    status = 200
    view.draw(true)
    await pass(1000)
    expect(shown()).toContain('content of one')
    expect(lists.at(-1)).toBeUndefined()
    await pass(9000)
    expect(shown()).toContain('content of two')
    expect(reads).toHaveLength(3)
  })
})

describe('Retry by hand', () => {
  it('after an event that named no key: the answer has the key it had, and the list goes out once more', async () => {
    page()
    await pass(3000)
    status = 503
    report('key-one none')
    await pass(7000)
    expect(reads).toHaveLength(1 + 4)
    expect(lists).toHaveLength(1)
    status = 200
    fireEvent.click(screen.getByRole('button', { name: /retry/i }))
    await pass(60_000)
    expect(shown()).toContain('content of one')
    expect(reads).toHaveLength(6)
    expect(lists).toEqual(['v1.one', 'v1.one'])
  })
})
