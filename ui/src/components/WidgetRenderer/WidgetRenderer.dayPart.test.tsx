// @vitest-environment jsdom
/**
 * A WIDGET READ TWICE (utils/sessionPick: once more for one day) in the live list. The real renderer, hook, query client and
 * stream manager; the network is the only stand-in and the clock is ours. Each part has a key and a digest of its own; an
 * event for either one reads both, once.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { RoutesContext, type RoutesContextType } from '../../context/routesContextObject'
import { __resetRefreshEntries, refreshManager } from '../../hooks/refreshSse'
import { WidgetTransportProvider, type WidgetTransport } from '../../transport/widgetTransport'
import type { WidgetProps } from '../../types/Widget'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: true } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

const Probe = ({ widgetData }: WidgetProps<{ rows: { n: number }[] }>) => <p>{widgetData.rows.map(({ n }) => `count ${n}`).join(',') || 'no line'}</p>
registerWidget({ component: Probe, kind: 'DayProbe' } as unknown as WidgetModule)

const DAY = '2026-12-20'
const at = (hour: number) => Date.parse(`${DAY}T${hour}:00:00Z`)
const ACCEPTS = { 'X-Snowplow-Refreshes-Accepts': 'key' }

type Part = 'day' | 'main'
interface Listed { extras?: Record<string, unknown>; held?: string; key: string; name: string }
/** What snowplow has for each part: `status` of its `/call` (`hangs`: never answered), its key and its digest. */
const parts: Record<Part, { digest: string; key: string; status: number | 'hangs'; takes?: number }> = {
  day: { digest: '', key: '', status: 200 },
  main: { digest: '', key: '', status: 200 },
}
/** The hours of the day's events as they are served. */
let hours: number[] = []
const reads: string[] = []
const readAt: number[] = []
const lists: Listed[][] = []
let stream: ReadableStreamDefaultController<Uint8Array> | undefined

const untilAborted = (signal: AbortSignal) => new Promise<never>((_resolve, reject) => {
  signal.addEventListener('abort', () => { reject(signal.reason as Error) })
})
const answer = (url: string, init?: RequestInit): Promise<Response> => {
  const { pathname, searchParams } = new URL(url, 'http://sp.test')
  if (pathname.endsWith('/capabilities')) { return Promise.resolve(new Response(JSON.stringify({ capabilities: ['refreshes.key'] }), { status: 200 })) }
  if (pathname.endsWith('/refreshes')) {
    lists.push(JSON.parse(init?.body as string) as Listed[])
    return Promise.resolve(new Response(new ReadableStream<Uint8Array>({ start(controller) { stream = controller } }), { headers: ACCEPTS, status: 200 }))
  }
  const name = searchParams.get('name')!
  const metadata = { name, uid: name }
  if (name !== 'counted') {
    return Promise.resolve(new Response(
      JSON.stringify({ kind: 'DayProbe', metadata, status: { resourcesRefs: { items: [] }, widgetData: { rows: [{ n: 77 }] } } }),
      { headers: { ...ACCEPTS, 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': 'v1.other', 'X-Snowplow-Refresh-Key': 'key-other' }, status: 200 },
    ))
  }
  const which: Part = searchParams.get('extras')?.includes('sessionDay') ? 'day' : 'main'
  reads.push(which)
  readAt.push(Date.now())
  const { digest, key, status } = parts[which]
  if (status === 'hangs') { return untilAborted(init!.signal!) }
  if (status !== 200) { return Promise.resolve(new Response(JSON.stringify({ code: status, kind: 'Status', status: 'Failure' }), { headers: ACCEPTS, status })) }
  const entry = { into: 'rows.0.n', key: 'a', removeWhenZero: 'rows.0', value: 'previousLogin' }
  const pick = which === 'day' ? { ...entry, later: 0, times: hours.map(at) } : { ...entry, days: { [DAY]: 3 } }
  return Promise.resolve(new Response(
    JSON.stringify({ kind: 'DayProbe', metadata, status: { resourcesRefs: { items: [] }, widgetData: { rows: [{ n: 0 }], sessionPick: [pick] } } }),
    { headers: { ...ACCEPTS, 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': digest, 'X-Snowplow-Refresh-Key': key }, status: 200 },
  ))
}
const network = async (url: string, init?: RequestInit): Promise<Response> => {
  const takes = url.includes('name=counted') && !url.includes('sessionDay') ? parts.main.takes : undefined
  await new Promise((resolve) => { setTimeout(resolve, takes ?? 200) })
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
const event = (...words: string[]) => { stream!.enqueue(new TextEncoder().encode(words.map((word) => `event: refresh\ndata: ${word}\n\n`).join(''))) }
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })
const page = (queryClient: QueryClient, names = ['counted']) => (
  <MemoryRouter>
    <RoutesContext.Provider value={{ deniedRoutes: [], menuRoutes: [] } as unknown as RoutesContextType}>
      <QueryClientProvider client={queryClient}>
        <WidgetTransportProvider value={transport}>
          <App>{names.map((name) => <WidgetRenderer key={name} widgetEndpoint={`/call?resource=dayprobes&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=${name}&namespace=ns`} />)}</App>
        </WidgetTransportProvider>
      </QueryClientProvider>
    </RoutesContext.Provider>
  </MemoryRouter>
)
const listed = (list: Listed[] | undefined, which: Part) => list?.find(({ extras, name }) => name === 'counted' && ('sessionDay' in (extras ?? {})) === (which === 'day'))
/** The page, drawn and at rest: both parts read once, one list. */
const drawn = async (names?: string[]) => {
  const view = render(page(client(), names))
  await pass(3000)
  expect(shown()).toContain('count 3')
  expect(reads).toEqual(['main', 'day'])
  return view
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(new Date('2026-12-29T12:00:00Z'))
  vi.spyOn(Math, 'random').mockReturnValue(0)
  localStorage.setItem('K_user', JSON.stringify({ previousLogin: `${DAY}T10:00:00Z`, user: { username: 'ada' } }))
  parts.main = { digest: 'v1.main', key: 'key-main', status: 200 }
  parts.day = { digest: 'v1.day', key: 'key-day', status: 200 }
  hours = [11, 12, 13]
  reads.length = 0
  readAt.length = 0
  lists.length = 0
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
  localStorage.clear()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('the two parts of a widget read twice', () => {
  it('are both in the list, each with its own key and digest; at rest nothing is read or sent again', async () => {
    await drawn()
    expect(listed(lists.at(-1), 'main')).toMatchObject({ held: 'v1.main', key: 'key-main' })
    expect(listed(lists.at(-1), 'day')).toMatchObject({ extras: { sessionDay: DAY }, held: 'v1.day', key: 'key-day' })
    expect(JSON.stringify(lists)).not.toContain('T10:00')
    const opened = lists.length
    expect(opened).toBe(1)
    await pass(180_000)
    expect(reads).toHaveLength(2)
    expect(lists).toHaveLength(opened)
  })

  it.each([
    ['the widget', [['key-main key-main']]],
    ['its day', [['key-day key-day']]],
    ['both, together', [['key-main key-main', 'key-day key-day']]],
    ['both, one shortly after the other', [['key-day key-day'], ['key-main key-main']]],
  ])('an event for %s reads both, once', async (_what, writes) => {
    await drawn()
    hours = [11, 12]
    parts.day.digest = 'v1.day2'
    event(...writes[0])
    await pass(60)
    if (writes[1]) { event(...writes[1]) }
    await pass(120_000)
    expect(reads.slice(2)).toEqual(['main', 'day'])
    expect(shown()).toContain('count 2')
    expect(lists).toHaveLength(1)
  })

  it('a report during a running read is owed one more, of both', async () => {
    await drawn()
    event('key-main key-main')
    await pass(300)
    event('key-day key-day', 'key-main key-main')
    await pass(120_000)
    expect(reads.slice(2)).toEqual(['main', 'day', 'main', 'day'])
  })

  it('a day part whose key no event has named: the list is opened again, with its new key and digest', async () => {
    await drawn()
    parts.day = { digest: 'v1.day2', key: 'key-day2', status: 200 }
    event('key-main key-main')
    await pass(120_000)
    expect(lists).toHaveLength(2)
    expect(listed(lists[1], 'day')).toMatchObject({ held: 'v1.day2', key: 'key-day2' })
    expect(listed(lists[1], 'main')).toMatchObject({ held: 'v1.main', key: 'key-main' })
    expect(reads.slice(2)).toEqual(['main', 'day'])
  })
})

describe('a part not served, then served again', () => {
  it('in the day part: its line goes, the widget stays, and nothing is sent round and round', async () => {
    await drawn()
    parts.day.status = 403
    event('key-day none')
    await pass(1000)
    expect(shown()).toContain('no line')
    await pass(180_000)
    expect(reads.slice(2)).toEqual(['main', 'day'])
    expect(lists).toHaveLength(1)

    parts.day = { digest: 'v1.day3', key: 'key-day3', status: 200 }
    event('key-day key-day3')
    await pass(1000)
    expect(shown()).toContain('count 3')
  })

  it('in the whole widget: neither part holds anything any more, and nothing is sent round and round', async () => {
    await drawn(['counted', 'other'])
    const opened = lists.length
    parts.main.status = 403
    parts.day.status = 403
    event('key-main none', 'key-day none')
    await pass(180_000)
    expect(reads.slice(2)).toEqual(['main'])
    expect(shown()).not.toContain('count 3')
    expect(lists).toHaveLength(opened)

    // The next list, whatever opens it, says so of both.
    stream!.close()
    await pass(5000)
    expect(listed(lists.at(-1), 'main')).toMatchObject({ held: 'none', key: 'key-main' })
    expect(listed(lists.at(-1), 'day')).toMatchObject({ held: 'none', key: 'key-day' })

    parts.main.status = 200
    parts.day.status = 200
    const before = reads.length
    event('key-main key-main', 'key-day key-day')
    await pass(120_000)
    expect(shown()).toContain('count 3')
    expect(reads.slice(before)).toEqual(['main', 'day'])
  })
})

describe('reads that fail', () => {
  it('of the day: read on after 8, 16, 32 s, as one series, until it answers', async () => {
    await drawn()
    parts.day.status = 503
    const from = Date.now()
    event('key-day key-day')
    await pass(70_000)
    expect(shown()).toContain('no line')
    expect(reads.slice(2)).toEqual(['main', 'day', 'main', 'day', 'main', 'day', 'main', 'day'])
    expect(readAt.slice(2).filter((_time, index) => index % 2 === 0).map((time) => Math.round((time - from) / 1000))).toEqual([0, 9, 25, 58])
    parts.day.status = 200
    await pass(41_000)
    expect(shown()).toContain('count 3')
    const answered = reads.length
    await pass(120_000)
    expect(reads).toHaveLength(answered)
  })

  it('of the widget, which then has no day either: one series, not two', async () => {
    await drawn()
    parts.main.status = 503
    parts.day.status = 503
    event('key-main key-main', 'key-day key-day')
    await pass(180_000)
    // the four of the query, then after 8, 16, 32, 40, 40 s
    expect(reads.slice(2)).toEqual(Array.from({ length: 9 }, () => 'main'))
    parts.main.status = 200
    parts.day.status = 200
    await pass(41_000)
    expect(shown()).toContain('count 3')
    const answered = reads.length
    await pass(120_000)
    expect(reads).toHaveLength(answered)
  })

  it('of the day, never answered from the first read on: the widget is shown after 30 s, and the line comes when the day answers', async () => {
    parts.day.status = 'hangs'
    render(page(client()))
    await pass(29_900)
    expect(shown()).not.toContain('no line')
    await pass(400)
    expect(shown()).toContain('no line')
    // 8 s later, 30 s too late again; then 16 s later
    await pass(60_000)
    expect(reads).toEqual(['main', 'day', 'main', 'day', 'main', 'day'])
    expect(readAt.filter((_time, index) => index % 2 === 0).map((time) => Math.round((time - readAt[0]) / 1000))).toEqual([0, 38, 84])
    expect(shown()).toContain('no line')
    parts.day.status = 200
    await pass(60_000)
    expect(shown()).toContain('count 3')
    const answered = reads.length
    await pass(120_000)
    expect(reads).toHaveLength(answered)
  })

  it('of the day, after a widget that took 29 s itself: both together no longer than 30 s', async () => {
    parts.main.takes = 28_800
    parts.day.status = 'hangs'
    render(page(client()))
    await pass(29_900)
    expect(reads).toEqual(['main', 'day'])
    expect(shown()).not.toContain('no line')
    await pass(400)
    expect(shown()).toContain('no line')
  })

  it('of the day, too late: the new answer of the widget is shown all the same, and what the day held is read on', async () => {
    await drawn()
    parts.main.digest = 'v1.main2'
    parts.day.status = 'hangs'
    event('key-main key-main')
    await pass(31_000)
    expect(shown()).toContain('no line')
    parts.day.status = 200
    hours = [11]
    stream!.close()
    await pass(1500)
    expect(lists).toHaveLength(2)
    expect(listed(lists[1], 'main')).toMatchObject({ held: 'v1.main2', key: 'key-main' })
    await pass(10_000)
    expect(shown()).toContain('count 1')
    expect(reads.slice(2)).toEqual(['main', 'day', 'main', 'day'])
  })
})

describe('a widget that leaves the page', () => {
  it('takes both subscriptions with it', async () => {
    const queryClient = client()
    const view = render(page(queryClient, ['counted', 'other']))
    await pass(3000)
    expect(lists.at(-1)).toHaveLength(3)
    const openings = lists.length
    view.rerender(page(queryClient, ['other']))
    await pass(3000)
    // The stream goes on: what it still tells of the parts that left leads to no read, and the next list is without them.
    const before = reads.length
    event('key-main key-main', 'key-day key-day')
    await pass(120_000)
    expect(reads).toHaveLength(before)
    expect(lists).toHaveLength(openings)
    view.rerender(page(queryClient, ['other', 'third']))
    await pass(3000)
    expect(lists).toHaveLength(openings + 1)
    expect(lists.at(-1)!.map(({ name }) => name)).toEqual(['other', 'third'])
    expect(reads).toHaveLength(before)
  })
})
