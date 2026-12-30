// @vitest-environment jsdom
/**
 * WHAT A PART SHOWS AFTER THE READ A SIGNAL ON ITS KEY STARTS. The real renderer, query client and stream manager; the
 * network is the only stand-in: `/call` answers per part, `/refreshes` hands out a stream the test writes to.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageRootProvider } from '../../context/PageRootContext'
import { RoutesContext, type RoutesContextType } from '../../context/routesContextObject'
import { __resetRefreshEntries, refreshManager } from '../../hooks/refreshSse'
import { WidgetTransportProvider, type WidgetTransport } from '../../transport/widgetTransport'

import '../../widgets/load'

import WidgetRenderer from './WidgetRenderer'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: true } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

const endpoint = (name: string) => `/call?resource=paragraphs&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=${name}&namespace=ns`

/** Snowplow says a part may name its key; off for an older one. */
let accepts = true
/** Snowplow compares `held` on every opening and signals under the sent name what differs. */
let compares = false
/** A part that draws others. */
const children = new Map<string, string[]>()
/** A button that reads another part again: its name, and the address it names. */
const buttons = new Map<string, string>()
/** Which content a part has now; its key and digest change with it. */
const versions = new Map<string, string>()
/** What the next read of each part answers. */
const next = new Map<string, number>()
const reads: { at: number; name: string }[] = []
const lists: { class?: string; held?: string; key?: string; name: string }[][] = []
let streams: ReadableStreamDefaultController<Uint8Array>[] = []
let subscribeStatus = 200
let signalAtOnce: string | undefined

/** As snowplow writes it: with a second word, the key the stream is on, where it takes `key`. */
const frame = (key: string) => new TextEncoder().encode(`event: refresh\ndata: ${accepts ? `${key} ${key}` : key}\n\n`)

const answer = (name: string): Response => {
  const status = next.get(name) ?? 200
  if (status !== 200) {
    return new Response(JSON.stringify({ code: status, kind: 'Status', status: 'Failure' }), { headers: { 'Content-Type': 'application/json' }, status })
  }
  const kids = children.get(name)
  const target = buttons.get(name)
  const version = versions.get(name) ?? ''
  const button = target && {
    kind: 'Button',
    status: {
      resourcesRefs: { items: [{ allowed: true, id: 'target', path: target, payload: {}, verb: 'GET' }] },
      widgetData: { actions: { refresh: [{ id: 'again', loading: { display: true }, resourceRefId: 'target', type: 'refresh' }] }, clickActionId: 'again', label: 'Read again' },
    },
  }
  const body = button || (kids
    ? { kind: 'Flex', status: { resourcesRefs: { items: kids.map((id) => ({ allowed: true, id, path: endpoint(id), payload: {}, verb: 'GET' })) }, widgetData: { items: kids.map((resourceRefId) => ({ resourceRefId })) } } }
    : { kind: 'Paragraph', status: { resourcesRefs: { items: [] }, widgetData: { text: `content of ${name}${version}` } } })
  return new Response(
    JSON.stringify({ apiVersion: 'widgets.templates.krateo.io/v1beta1', metadata: { name, uid: name }, spec: {}, ...body }),
    { headers: { 'Content-Type': 'application/json', ...(accepts ? { 'X-Snowplow-Refreshes-Accepts': 'key' } : {}), 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': `digest-${name}${version}`, 'X-Snowplow-Refresh-Key': `key-${name}${version}` }, status: 200 },
  )
}

const network = vi.fn((url: string, init?: RequestInit): Promise<Response> => {
  const address = new URL(url, 'http://sp.test')
  if (address.pathname.endsWith('/refreshes')) {
    lists.push(JSON.parse(init?.body as string) as { class?: string; held?: string; key?: string; name: string }[])
    if (subscribeStatus !== 200) { return Promise.resolve(new Response('refused', { status: subscribeStatus })) }
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        streams.push(controller)
        if (compares) {
          lists.at(-1)?.forEach((coord) => {
            if (coord.key && coord.held !== `digest-${coord.name}`) { controller.enqueue(frame(coord.key)) }
          })
        }
        if (signalAtOnce) {
          controller.enqueue(frame(signalAtOnce))
          signalAtOnce = undefined
        }
      },
    })
    return Promise.resolve(new Response(body, { headers: accepts ? { 'X-Snowplow-Refreshes-Accepts': 'key' } : {}, status: 200 }))
  }
  const name = address.searchParams.get('name') as string
  reads.push({ at: Date.now(), name })
  return Promise.resolve(answer(name))
})

const transport = {
  fetch: (url: string, init?: RequestInit) => network(url, init),
  identity: 'signed-in',
  live: true,
  onUnauthorized: () => undefined,
  session: { getAccessToken: () => 'test-token', isResumePending: () => false, resume: () => Promise.resolve('resumed'), sessionEnded: () => undefined, signInAgain: () => undefined, subscribeSse: () => () => undefined },
  writes: true,
} as unknown as WidgetTransport

const NO_ROUTES = { deniedRoutes: [], menuRoutes: [] } as unknown as RoutesContextType

type Where = 'frame' | 'part' | 'root'

const page = (names: string[], where: Where = 'part') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const tree = (shown: string[]) => (
    <MemoryRouter>
      <RoutesContext.Provider value={NO_ROUTES}>
        <QueryClientProvider client={client}>
          <WidgetTransportProvider value={transport}>
            <App>
              {shown.map((name) => {
                const part = <WidgetRenderer frame={where === 'frame'} key={name} widgetEndpoint={endpoint(name)} />
                return where === 'root' ? <PageRootProvider endpoint={endpoint(name)} key={name}>{part}</PageRootProvider> : part
              })}
            </App>
          </WidgetTransportProvider>
        </QueryClientProvider>
      </RoutesContext.Provider>
    </MemoryRouter>
  )
  const view = render(tree(names))
  return { ...view, show: (shown: string[]) => { view.rerender(tree(shown)) } }
}

const readsOf = (name: string) => reads.filter((read) => read.name === name).length
const sleep = (ms: number) => new Promise<void>((resolve) => { setTimeout(resolve, ms) })
const pause = (ms: number) => act(() => sleep(ms))
const signal = (key: string) => {
  act(() => { streams.at(-1)?.enqueue(frame(key)) })
}
const WAIT = { timeout: 5000 }

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})

beforeEach(() => {
  next.clear()
  reads.length = 0
  lists.length = 0
  streams = []
  subscribeStatus = 200
  signalAtOnce = undefined
  accepts = true
  compares = false
  children.clear()
  buttons.clear()
  versions.clear()
  // The stream manager calls the global fetch; the widgets read through the transport. Both are this network.
  vi.stubGlobal('fetch', network)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
  vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})

afterEach(() => {
  cleanup()
  refreshManager.reset()
  __resetRefreshEntries()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  network.mockClear()
})

describe('a signal on the sent key, and a part not served by the read it starts', () => {
  it.each([
    ['part', 'widget-forbidden'],
    ['root', 'forbidden-page'],
    ['frame', 'frame-forbidden'],
  ] as const)('%s: one read, no retry, and the part draws its state', async (where, state) => {
    const view = page(['one'], where)
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists.at(-1)?.[0]?.key).toBe('key-one') }, WAIT)

    next.set('one', 403)
    signal('key-one')

    await view.findByTestId(state, {}, WAIT)
    expect(document.body.textContent).not.toContain('content of one')
    await pause(2500)
    expect(readsOf('one')).toBe(2)
    expect(lists).toHaveLength(1)
  }, 20_000)

  it('the signal comes with the accepted subscription: one read, then the state of the part is drawn', async () => {
    signalAtOnce = 'key-one'
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    next.set('one', 403)

    await view.findByTestId('widget-forbidden', {}, WAIT)
    await pause(2500)
    expect(readsOf('one')).toBe(2)
    expect(lists).toHaveLength(1)
  }, 20_000)

  it('a 400 without the word to the subscription: the content stays, the part is read once, and the list goes out once more without names', async () => {
    subscribeStatus = 400
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists.length).toBeGreaterThan(0) }, WAIT)

    await pause(3000)
    expect(view.queryByText('content of one')).not.toBeNull()
    expect(lists.map((list) => list.map(({ key }) => key))).toEqual([['key-one'], [undefined]])
    expect(readsOf('one')).toBe(2)
  }, 20_000)

  it('after that, a stream opened again still names the part with its old key: one signal, one read, no loop', async () => {
    const view = page(['one', 'two'])
    await view.findByText('content of one', {}, WAIT)
    await view.findByText('content of two', {}, WAIT)
    await waitFor(() => { expect(lists.at(-1)).toHaveLength(2) }, WAIT)

    next.set('one', 403)
    signal('key-one')
    await view.findByTestId('widget-forbidden', {}, WAIT)

    const opened = lists.length
    view.show(['one', 'two', 'three'])
    await waitFor(() => { expect(lists.length).toBe(opened + 1) }, WAIT)
    expect(lists.at(-1)?.find((coord) => coord.name === 'one')?.key).toBe('key-one')
    expect(readsOf('one')).toBe(2)

    signal('key-one')
    await waitFor(() => { expect(readsOf('one')).toBe(3) }, WAIT)
    await pause(2500)
    expect(readsOf('one')).toBe(3)
    expect(lists.length).toBe(opened + 1)
    expect(view.queryByTestId('widget-forbidden')).not.toBeNull()
  }, 30_000)
})

describe('a signal on the sent key, and a 500 to the read it starts', () => {
  it('the last content stays during the three retries, then gives way to the error state', async () => {
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)

    next.set('one', 500)
    signal('key-one')

    await waitFor(() => { expect(readsOf('one')).toBe(4) }, { interval: 100, timeout: 3500 })
    expect(view.queryByText('content of one')).not.toBeNull()
    await view.findByTestId('widget-error', {}, { timeout: 6000 })
    expect(document.body.textContent).not.toContain('content of one')
    const at = reads.filter((read) => read.name === 'one').slice(1).map((read) => read.at)
    process.stdout.write(`reads after the signal, ms from the first: ${at.map((time) => time - at[0]).join(', ')}; error state at ${Date.now() - at[0]}\n`)
    expect(readsOf('one')).toBe(5)
  }, 30_000)
})

describe('a part whose reads fail', () => {
  it('is read on after its error, one request at a time, and shows its content again when an answer comes', async () => {
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)
    next.set('one', 503)
    signal('key-one')
    await waitFor(() => { expect(document.body.textContent).not.toContain('content of one') }, { timeout: 9000 })
    expect(readsOf('one')).toBe(5)

    // nobody signals anything: what snowplow serves has not changed
    await waitFor(() => { expect(readsOf('one')).toBe(6) }, { timeout: 10_000 })
    next.delete('one')
    await pause(3000)
    expect(readsOf('one')).toBe(6)
    await view.findByText('content of one', {}, { timeout: 16_000 })
    expect(readsOf('one')).toBe(7)
    await pause(2000)
    expect(readsOf('one')).toBe(7)
  }, 50_000)

  it('meanwhile the list goes on with the key and the digest the part has', async () => {
    compares = true
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)
    next.set('one', 503)
    signal('key-one')
    await waitFor(() => { expect(document.body.textContent).not.toContain('content of one') }, { timeout: 9000 })
    view.show(['one', 'two'])
    await waitFor(() => { expect(lists.at(-1)).toHaveLength(2) }, WAIT)
    expect(lists.at(-1)?.find((coord) => coord.name === 'one')).toMatchObject({ held: 'digest-one', key: 'key-one' })
  }, 30_000)

  it('without `key`: a failed part is read again with the next read', async () => {
    accepts = false
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)
    next.set('one', 503)
    signal('key-one')
    await waitFor(() => { expect(document.body.textContent).not.toContain('content of one') }, { timeout: 9000 })
    await pause(10_000)
    expect(readsOf('one')).toBe(5)
  }, 40_000)
})

/** The entry of a part in the last list sent. */
const listed = (name: string) => lists.at(-1)?.find((coord) => coord.name === name)

describe('a part that is not served is listed with held none', () => {
  it('not served, then served while another part opens the stream again: read again and shown', async () => {
    compares = true
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)
    next.set('one', 403)
    signal('key-one')
    await view.findByTestId('widget-forbidden', {}, WAIT)

    next.delete('one')
    view.show(['one', 'two'])

    await view.findByText('content of one', {}, WAIT)
    expect(lists.some((list) => list.some((coord) => coord.name === 'one' && coord.held === 'none' && coord.key === 'key-one'))).toBe(true)
    // the good answer's digest takes its place at the next opening
    view.show(['one', 'two', 'three'])
    await waitFor(() => { expect(listed('three')).toBeDefined() }, WAIT)
    expect(listed('one')?.held).toBe('digest-one')
  }, 30_000)

  it('a container that is no longer served, whose parts leave the page: the reads end', async () => {
    compares = true
    children.set('box', ['kid-a', 'kid-b'])
    const view = page(['box'])
    await view.findByText('content of kid-b', {}, WAIT)
    await waitFor(() => { expect(listed('kid-b')).toBeDefined() }, WAIT)
    const before = readsOf('box')

    next.set('box', 403)
    signal('key-box')
    await view.findByTestId('widget-forbidden', {}, WAIT)
    await pause(3000)

    // the signal's read, and one for the opening the leaving parts cause
    expect(readsOf('box') - before).toBe(2)
    const openings = lists.length
    await pause(2000)
    expect(lists).toHaveLength(openings)
    expect(readsOf('box') - before).toBe(2)
  }, 30_000)

  it('a 401 is not marked: no extra read when the stream opens again', async () => {
    compares = true
    const view = page(['one'])
    await view.findByText('content of one', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)
    next.set('one', 401)
    signal('key-one')
    await waitFor(() => { expect(readsOf('one')).toBe(2) }, WAIT)

    view.show(['one', 'two'])
    await waitFor(() => { expect(listed('two')).toBeDefined() }, WAIT)
    await pause(1500)

    expect(listed('one')?.held).toBe('digest-one')
    expect(readsOf('one')).toBe(2)
  }, 30_000)
})

describe('a part not served by its first read', () => {
  it('opens the stream again, once, to be listed too', async () => {
    const view = page(['two'])
    await view.findByText('content of two', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)

    next.set('one', 403)
    view.show(['two', 'one'])
    await view.findByTestId('widget-forbidden', {}, WAIT)
    await pause(2000)
    expect(lists).toHaveLength(2)
    expect(listed('one')).toMatchObject({ class: 'widgets', held: 'none' })
    expect(listed('one')?.key).toMatch(/^[0-9a-f]{64}$/)
  }, 30_000)

  it('a good answer brings its own key and digest, and our name is forgotten', async () => {
    compares = true
    next.set('one', 403)
    const view = page(['one', 'two'])
    await view.findByTestId('widget-forbidden', {}, WAIT)
    await view.findByText('content of two', {}, WAIT)
    await waitFor(() => { expect(listed('one')?.held).toBe('none') }, WAIT)
    const ours = listed('one')?.key

    next.delete('one')
    view.show(['one', 'two', 'three'])

    await view.findByText('content of one', {}, WAIT)
    // the list that is open goes on under our name; the next one carries snowplow's
    view.show(['one', 'two', 'three', 'four'])
    await waitFor(() => { expect(listed('one')).toMatchObject({ held: 'digest-one', key: 'key-one' }) }, WAIT)
    expect(lists.at(-1)?.some((coord) => coord.key === ours)).toBe(false)
  }, 30_000)

  it('the only part of the page, and no answer has said that `key` is taken: nothing is sent', async () => {
    accepts = false
    next.set('one', 403)
    const view = page(['one'])
    await view.findByTestId('widget-forbidden', {}, WAIT)
    await pause(2000)
    expect(lists).toHaveLength(0)
    expect(readsOf('one')).toBe(1)
    expect(document.querySelector('.ant-notification')).toBeNull()
  }, 30_000)

  it('an older snowplow: the parts that are served are listed as ever, the other one is not', async () => {
    accepts = false
    next.set('one', 403)
    const view = page(['one', 'two'])
    await view.findByTestId('widget-forbidden', {}, WAIT)
    await waitFor(() => { expect(lists).toHaveLength(1) }, WAIT)
    await pause(1000)
    expect(lists).toHaveLength(1)
    expect(lists[0].map(({ held, key, name }) => ({ held, key, name }))).toEqual([{ held: 'digest-two', key: undefined, name: 'two' }])
  }, 30_000)
})

/** The address of a part as an author may write it: the parameters in another order, nothing encoded. */
const written = (name: string) => `/call?namespace=ns&name=${name}&apiVersion=widgets.templates.krateo.io/v1beta1&resource=paragraphs`

describe('the refresh action and a part on the live list', () => {
  const open = async () => {
    buttons.set('button', written('one'))
    const view = page(['one', 'two', 'button'])
    await view.findByText('content of one', {}, WAIT)
    await view.findByText('content of two', {}, WAIT)
    const button = await view.findByRole('button', { name: /Read again/ }, WAIT)
    await waitFor(() => { expect(lists.at(-1)).toHaveLength(3) }, WAIT)
    const press = () => {
      act(() => { button.click() })
    }
    return { ...view, press }
  }

  it('reads that part once and nothing else, opens nothing, and the part goes on being updated', async () => {
    const view = await open()
    const opened = lists.length
    view.press()
    await waitFor(() => { expect(readsOf('one')).toBe(2) }, WAIT)
    await pause(2500)
    expect({ button: readsOf('button'), one: readsOf('one'), opened: lists.length, two: readsOf('two') }).toEqual({ button: 1, one: 2, opened, two: 1 })

    signal('key-one')
    await waitFor(() => { expect(readsOf('one')).toBe(3) }, WAIT)
  }, 20_000)

  it('an answer with another key and digest is shown, and the list goes out with them', async () => {
    compares = true
    const view = await open()
    const opened = lists.length
    versions.set('one', ', newer')
    view.press()
    await view.findByText('content of one, newer', {}, WAIT)
    await waitFor(() => { expect(listed('one')).toMatchObject({ held: 'digest-one, newer', key: 'key-one, newer' }) }, WAIT)
    await pause(2500)
    expect({ one: readsOf('one'), opened: lists.length }).toEqual({ one: 2, opened: opened + 1 })
  }, 20_000)

  it('on a part whose reads fail: a good answer is shown at once and ends the reads that were still to come', async () => {
    const view = await open()
    next.set('one', 503)
    signal('key-one')
    await waitFor(() => { expect(document.body.textContent).not.toContain('content of one') }, { timeout: 9000 })
    const before = readsOf('one')
    next.delete('one')
    view.press()
    await view.findByText('content of one', {}, WAIT)
    expect(readsOf('one')).toBe(before + 1)
    // The next read by itself would have come after 6 to 8 s.
    await pause(9000)
    expect(readsOf('one')).toBe(before + 1)
  }, 40_000)
})
