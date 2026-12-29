// @vitest-environment jsdom
/**
 * THE LIVE-UPDATE LIST'S LIMITS come from snowplow's answer headers; an answer without them is today's 16,384 bytes and 512
 * entries. A list refused as too long is sent once more, shorter, and what is left out is said in the console and counted.
 */
import { SpanStatusCode, trace } from '@opentelemetry/api'
import { InMemorySpanExporter, SimpleSpanProcessor, WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'

import { ContractSpanProcessor } from '../otel/spanContract'

import { __resetLiveList, recordLiveList, SETTLE_MS } from './liveListTelemetry'
import { __resetRefreshEntries, fitLiveList, liveLimitsOf, type LiveListOutcome, RefreshManager, type RefreshCoords } from './refreshSse'

const CRED = { getAccessToken: () => 'test-token', resume: () => Promise.resolve('resumed' as const) }

const coords = (index: number): RefreshCoords =>
  ({ class: 'widgets', extras: { filler: 'x'.repeat(300) }, group: 'widgets.templates.krateo.io', name: `part-${index}`, namespace: 'ns', resource: 'tables', version: 'v1beta1' })

/** About 450 B an entry: the default 16 KiB holds a little over 30 of these. */
const PARTS = 100

// A getter: the same answer served twice must hand out a stream of its own each time.
const answer = (status: number, named: Record<string, string> = {}): Response => ({
  get body() { return status === 200 ? new ReadableStream<Uint8Array>({ start() { /* held open */ } }) : null },
  headers: new Headers(named),
  ok: status === 200,
  status,
  text: () => Promise.resolve('too long'),
}) as unknown as Response

const LONG = { 'X-Snowplow-Refreshes-Max-Bytes': '524288', 'X-Snowplow-Refreshes-Max-Entries': '512' }

const serve = (...answers: Response[]) => {
  let next = 0
  const fetchMock = vi.fn((_url: string, _init?: RequestInit) => {
    const response = answers[Math.min(next, answers.length - 1)]
    next += 1
    return Promise.resolve(response)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const sentCounts = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.map(([, init]) => (JSON.parse(init!.body as string) as unknown[]).length)

const open = async (outcomes: LiveListOutcome[], parts = PARTS) => {
  const manager = new RefreshManager()
  manager.configure('https://snowplow.example', CRED, undefined, (outcome) => { outcomes.push(outcome) })
  for (let index = 0; index < parts; index += 1) { manager.arm(`w${index}`, coords(index), `key-${index}`, vi.fn()) }
  await vi.advanceTimersByTimeAsync(2000)
  return manager
}

const bytesOf = (init: RequestInit) => new TextEncoder().encode(init.body as string).length

let warn: MockInstance<typeof console.warn>
beforeEach(() => {
  vi.useFakeTimers()
  warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
})
afterEach(() => {
  __resetRefreshEntries()
  __resetLiveList()
  warn.mockRestore()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

const warnings = () => warn.mock.calls.map((args) => String(args[0])).join('\n')

describe('the limits of the live-update list', () => {
  it('a snowplow that names none: at most 16,384 bytes, the rest said and counted', async () => {
    const fetchMock = serve(answer(200))
    const outcomes: LiveListOutcome[] = []
    await open(outcomes)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(bytesOf(fetchMock.mock.calls[0][1]!)).toBeLessThanOrEqual(16384)
    const [subscribed] = sentCounts(fetchMock)
    expect(subscribed).toBeLessThan(PARTS)
    expect(warnings()).toContain('subscription truncated')
    expect(outcomes).toEqual([{ armed: PARTS, cause: 'bytes', subscribed }])
  })

  it('longer limits named on the answer: the list is opened again, whole, and only once', async () => {
    const fetchMock = serve(answer(200, LONG))
    const outcomes: LiveListOutcome[] = []
    await open(outcomes)
    const counts = sentCounts(fetchMock)
    expect(counts).toHaveLength(2)
    expect(counts[1]).toBe(PARTS)
    expect(outcomes.at(-1)).toEqual({ armed: PARTS, subscribed: PARTS })
  })

  it('413: once more with the shorter list', async () => {
    const fetchMock = serve(answer(200, LONG), answer(413), answer(200))
    const outcomes: LiveListOutcome[] = []
    await open(outcomes)
    const counts = sentCounts(fetchMock)
    expect(counts).toHaveLength(3)
    expect(counts[1]).toBe(PARTS)
    expect(counts[2]).toBe(counts[0])
    expect(outcomes.at(-1)).toEqual({ armed: PARTS, cause: 'bytes', subscribed: counts[0] })
  })

  it('413 again: no third try, nothing subscribed, said and counted', async () => {
    const fetchMock = serve(answer(200, LONG), answer(413), answer(413))
    const outcomes: LiveListOutcome[] = []
    await open(outcomes)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(warnings()).toContain(`none of the ${PARTS} armed widgets is subscribed`)
    expect(outcomes.at(-1)).toEqual({ armed: PARTS, cause: 'refused', subscribed: 0 })
  })

  it('413 for a list already within the default limits: the same list is not sent again', async () => {
    const fetchMock = serve(answer(413))
    const outcomes: LiveListOutcome[] = []
    await open(outcomes, 5)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(outcomes).toEqual([{ armed: 5, cause: 'refused', subscribed: 0 }])
  })

  it('an older snowplow answers 400 to a long list (rolling update): once more with the default one', async () => {
    const fetchMock = serve(answer(200, LONG), answer(400), answer(200))
    await open([])
    const counts = sentCounts(fetchMock)
    expect(counts).toHaveLength(3)
    expect(counts[2]).toBe(counts[0])
  })

  it('a 400 for another reason: one shorter try and no round trip for ever; the next change sends the long list again', async () => {
    const fetchMock = serve(answer(200, LONG), answer(400), answer(200, LONG))
    const manager = await open([])
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    manager.arm('late', coords(PARTS), 'key-late', vi.fn())
    await vi.advanceTimersByTimeAsync(2000)
    expect(sentCounts(fetchMock)[3]).toBe(PARTS + 1)
  })

  it('400 to the shorter list too: said in the console, no third try', async () => {
    const fetchMock = serve(answer(200, LONG), answer(400), answer(400))
    const outcomes: LiveListOutcome[] = []
    await open(outcomes)
    await vi.advanceTimersByTimeAsync(60_000)
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(warnings()).toContain('rejected the subscription (400): too long')
    expect(outcomes.at(-1)).toEqual({ armed: PARTS, cause: 'refused', subscribed: 0 })
  })

  it('reads each header on its own; a value that is no positive whole number is the default', () => {
    expect(liveLimitsOf(new Headers(LONG))).toEqual({ bytes: 524288, entries: 512 })
    expect(liveLimitsOf(new Headers({ 'X-Snowplow-Refreshes-Max-Bytes': 'no', 'X-Snowplow-Refreshes-Max-Entries': '40' }))).toEqual({ bytes: 16384, entries: 40 })
    expect(liveLimitsOf(undefined)).toEqual({ bytes: 16384, entries: 512 })
  })

  it('cuts by entries, and counts bytes, not characters', () => {
    expect(fitLiveList([1, 2, 3], { bytes: 100, entries: 2 })).toEqual({ cause: 'entries', list: [1, 2] })
    // ["éé","éé"] is 9 characters more than it looks: 13 bytes
    expect(fitLiveList(['éé', 'éé'], { bytes: 12, entries: 9 })).toEqual({ cause: 'bytes', list: ['éé'] })
    expect(fitLiveList(['éé', 'éé'], { bytes: 15, entries: 9 }).list).toHaveLength(2)
  })
})

describe('the count of a list that did not arrive whole', () => {
  const exporter = new InMemorySpanExporter()
  const provider = new WebTracerProvider({ spanProcessors: [new ContractSpanProcessor(new SimpleSpanProcessor(exporter), null)] })
  beforeAll(() => { trace.setGlobalTracerProvider(provider) })
  afterAll(() => { trace.disable() })
  beforeEach(() => { exporter.reset() })

  it('one span once the list has settled, with the route and the numbers only', async () => {
    recordLiveList({ armed: 47, cause: 'bytes', subscribed: 44 }, '/compositions/:namespace/:name')
    recordLiveList({ armed: 50, cause: 'bytes', subscribed: 46 }, '/compositions/:namespace/:name')
    await vi.advanceTimersByTimeAsync(SETTLE_MS)
    recordLiveList({ armed: 50, cause: 'bytes', subscribed: 46 }, '/compositions/:namespace/:name')
    await vi.advanceTimersByTimeAsync(SETTLE_MS)
    const spans = exporter.getFinishedSpans()
    expect(spans.map(({ name }) => name)).toEqual(['krateo.live.list.dropped'])
    expect(spans[0].status).toEqual({ code: SpanStatusCode.ERROR })
    expect(spans[0].attributes).toEqual({ 'http.route': '/compositions/:namespace/:name', 'krateo.live.armed': 50, 'krateo.live.cause': 'bytes', 'krateo.live.subscribed': 46 })
  })

  it('nothing for a list that arrives whole before it settles, or without a templated route', async () => {
    recordLiveList({ armed: 47, cause: 'bytes', subscribed: 44 }, '/x')
    recordLiveList({ armed: 47, subscribed: 47 }, '/x')
    recordLiveList({ armed: 47, cause: 'refused', subscribed: 0 }, null)
    await vi.advanceTimersByTimeAsync(SETTLE_MS * 2)
    expect(exporter.getFinishedSpans()).toHaveLength(0)
  })
})
