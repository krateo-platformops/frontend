// @vitest-environment jsdom
/**
 * The RUM export against snowplow's refusals, through the REAL exporter, transport and batcher
 * (`createRumSpanProcessor`, the factory tracing.ts uses). Only the network is a stub: a `fetch`
 * that answers what snowplow answers (exportLimits.ts cites the handler lines). Time is faked, so
 * the library's own retry waits are what is measured.
 */
import { context, propagation, trace } from '@opentelemetry/api'
import { WebTracerProvider } from '@opentelemetry/sdk-trace-web'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import {
  createRumSpanProcessor,
  RUM_MAX_EXPORT_BATCH_SIZE,
  RUM_SPAN_BYTE_BUDGET,
  SNOWPLOW_MAX_BODY_BYTES,
  SNOWPLOW_MAX_SPANS_PER_REQUEST,
} from './exportLimits'

/**
 * THE BROWSER BUILD OF THE EXPORTER. The package maps `platform/index` to `platform/browser` only
 * through its `browser` field, which a bundler honours (the shipped app) and vitest does not: left
 * alone, this file would exercise the Node http transport, not the `fetch` one the browser runs.
 * The browser build's own file is imported here, so the transport under test is the shipped one.
 */
vi.mock('@opentelemetry/exporter-trace-otlp-http', async () => {
  const browser = await import('../../node_modules/@opentelemetry/exporter-trace-otlp-http/build/esm/platform/browser/OTLPTraceExporter.js')
  return { OTLPTraceExporter: browser.OTLPTraceExporter }
})

const URL_ = 'http://localhost:3000/content/telemetry/v1/traces'

interface Call { at: number; bytes: number; spans: number }

let calls: Call[] = []
let answer: () => Response = () => new Response('{}', { status: 200 })
const realFetch = globalThis.fetch
let provider: WebTracerProvider | null = null
let t0 = 0

const resetGlobals = () => {
  trace.disable()
  context.disable()
  propagation.disable()
}

const spansIn = (body: string): number => {
  const parsed = JSON.parse(body) as { resourceSpans: { scopeSpans: { spans: unknown[] }[] }[] }
  return parsed.resourceSpans.reduce((total, resource) => total + resource.scopeSpans.reduce((inScope, scope) => inScope + scope.spans.length, 0), 0)
}

beforeEach(() => {
  vi.useFakeTimers()
  t0 = Date.now()
  calls = []
  answer = () => new Response('{}', { status: 200 })
  globalThis.fetch = vi.fn((_url: unknown, init?: RequestInit) => {
    const payload = init?.body as Uint8Array
    calls.push({ at: Date.now() - t0, bytes: payload.byteLength, spans: spansIn(new TextDecoder().decode(payload)) })
    return Promise.resolve(answer())
  })
  resetGlobals()
  provider = new WebTracerProvider({ spanProcessors: [createRumSpanProcessor(URL_)] })
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  globalThis.fetch = realFetch
  resetGlobals()
  provider = null
})

/** End `count` spans, each carrying `padding` bytes of attribute value. */
const endSpans = (count: number, padding = 0) => {
  const tracer = (provider as WebTracerProvider).getTracer('t')
  for (let i = 0; i < count; i++) {
    const span = tracer.startSpan('krateo.page.load')
    if (padding > 0) { span.setAttribute('pad', 'x'.repeat(padding)) }
    span.end()
  }
}

/** The batcher's timer (5 s) plus everything the retries can add (the 10 s export deadline). */
const runOut = async (ms = 60_000): Promise<void> => { await vi.advanceTimersByTimeAsync(ms) }

describe('429: bounded retry, then drop', () => {
  it('with Retry-After: waits what it says, retries 5 times, then drops the batch', async () => {
    answer = () => new Response('rate limited', { headers: { 'Retry-After': '1' }, status: 429 })
    endSpans(1)

    // the batcher's flush
    await vi.advanceTimersByTimeAsync(5000)
    expect(calls).toHaveLength(1)
    // under Retry-After: no retry yet
    await vi.advanceTimersByTimeAsync(900)
    expect(calls).toHaveLength(1)
    // past it
    await vi.advanceTimersByTimeAsync(200)
    expect(calls).toHaveLength(2)

    await runOut()
    // the first send + 5 retries, never a 7th
    expect(calls).toHaveLength(6)
    expect(calls.slice(1).map((call, index) => call.at - calls[index].at)).toEqual([1000, 1000, 1000, 1000, 1000])
  })

  it('with a Retry-After past the export deadline: does not retry, drops at once', async () => {
    answer = () => new Response('', { headers: { 'Retry-After': '60' }, status: 429 })
    endSpans(1)
    await runOut(120_000)
    expect(calls).toHaveLength(1)
  })

  it('without Retry-After: backs off 1s x1.5, inside the 10 s deadline, then drops', async () => {
    // no jitter
    vi.spyOn(Math, 'random').mockReturnValue(0.5)
    answer = () => new Response('', { status: 429 })
    endSpans(1)
    await runOut()
    expect(calls).toHaveLength(5)
    expect(calls.slice(1).map((call, index) => call.at - calls[index].at)).toEqual([1000, 1500, 2250, 3375])
  })

  it('never throws into the page, and drops what it could not send (no unbounded retention)', async () => {
    answer = () => new Response('', { headers: { 'Retry-After': '1' }, status: 429 })
    endSpans(3)
    await expect(runOut()).resolves.toBeUndefined()
    const sentOnce = calls.length
    expect(sentOnce).toBe(6)
    // an idle tab: nothing is kept to send again
    await runOut(120_000)
    expect(calls).toHaveLength(sentOnce)
  })
})

describe('413: never retried', () => {
  it('drops the batch on the first answer, no retry, no throw', async () => {
    answer = () => new Response('body too large', { status: 413 })
    endSpans(1)
    await expect(runOut(120_000)).resolves.toBeUndefined()
    expect(calls).toHaveLength(1)
  })
})

describe('a batch stays under snowplow\'s caps', () => {
  it('the batch size and the byte budget are consistent with the cap', () => {
    expect(RUM_MAX_EXPORT_BATCH_SIZE).toBeLessThanOrEqual(SNOWPLOW_MAX_SPANS_PER_REQUEST)
    expect(RUM_MAX_EXPORT_BATCH_SIZE * RUM_SPAN_BYTE_BUDGET).toBeLessThanOrEqual(SNOWPLOW_MAX_BODY_BYTES)
  })

  it('1500 spans of 3 KiB each (3x the measured size) go out in requests under the body and span caps', async () => {
    endSpans(1500, 3 * 1024)
    await runOut()
    expect(calls.reduce((total, call) => total + call.spans, 0)).toBe(1500)
    for (const call of calls) {
      expect(call.bytes).toBeLessThan(SNOWPLOW_MAX_BODY_BYTES)
      expect(call.spans).toBeLessThanOrEqual(SNOWPLOW_MAX_SPANS_PER_REQUEST)
    }
    expect(Math.max(...calls.map((call) => call.spans))).toBe(RUM_MAX_EXPORT_BATCH_SIZE)
  })
})
