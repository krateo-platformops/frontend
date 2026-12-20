// @vitest-environment jsdom
/**
 * `krateo.page.ready` (pageReady.ts, usePageReadySpan.ts), rule by rule, against a real SDK provider and the real contract
 * processor. Only react-query is stubbed, narrowly: the widget reads in flight and the widget reads on screen are what the
 * test controls, as `spanHooks.test.tsx` does for the other two hooks.
 */
import { context, SpanStatusCode, trace } from '@opentelemetry/api'
import { StackContextManager, WebTracerProvider, type ReadableSpan, type SpanProcessor } from '@opentelemetry/sdk-trace-web'
import { ATTR_HTTP_REQUEST_METHOD, ATTR_HTTP_RESPONSE_STATUS_CODE, ATTR_HTTP_ROUTE } from '@opentelemetry/semantic-conventions'
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PAGE_READY_CAP_MS, startPageReady } from './pageReady'
import {
  ATTR_ABANDONED,
  ATTR_NAVIGATION_TYPE,
  ATTR_PAGE_INCOMPLETE,
  ATTR_PAGE_WIDGETS,
  ATTR_PAGE_WIDGETS_ERRORED,
  ContractSpanProcessor,
  SPAN_NAMES,
} from './spanContract'
import { resetPageReadyForTests, usePageReadySpan } from './usePageReadySpan'

let inFlight = 0
let onScreen: Array<{ state: { status: string } }> = []

vi.mock('@tanstack/react-query', () => ({
  useIsFetching: () => inFlight,
  useQueryClient: () => ({ getQueryCache: () => ({ findAll: () => onScreen }) }),
}))

const ROUTE = '/compositions/:namespace/:name'
let recorded: ReadableSpan[] = []

const recorder = (): SpanProcessor => ({
  forceFlush: () => Promise.resolve(),
  onEnd: (span) => { recorded.push(span) },
  onStart: () => undefined,
  shutdown: () => Promise.resolve(),
})

const Page = ({ pathname, route }: { pathname: string; route: string | null }) => {
  usePageReadySpan(route, pathname)

  return null
}

const reads = (...statuses: string[]) => { onScreen = statuses.map((status) => ({ state: { status } })) }
const tick = async (ms = 5) => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms)
  })
}
const ready = () => recorded.filter((span) => span.name === SPAN_NAMES.pageReady)

beforeEach(() => {
  vi.useFakeTimers()
  recorded = []
  inFlight = 0
  onScreen = []
  resetPageReadyForTests()
  trace.disable()
  trace.setGlobalTracerProvider(new WebTracerProvider({ spanProcessors: [new ContractSpanProcessor(recorder(), 'https://portal.krateo.dev/content')] }))
})

afterEach(() => {
  vi.useRealTimers()
  trace.disable()
  context.disable()
})

describe('krateo.page.ready', () => {
  it('a hard load: dated from timeOrigin, typed hard, ended when the reads settle, with the counts as integers and status UNSET', async () => {
    const page = render(<Page pathname='/' route={ROUTE} />)
    inFlight = 2
    page.rerender(<Page pathname='/' route={ROUTE} />)
    await tick()
    expect(ready()).toHaveLength(0)

    reads('success', 'success', 'success')
    inFlight = 0
    page.rerender(<Page pathname='/' route={ROUTE} />)
    await tick()

    const [span] = ready()
    expect(ready()).toHaveLength(1)
    expect(span.attributes[ATTR_HTTP_ROUTE]).toBe(ROUTE)
    expect(span.attributes[ATTR_NAVIGATION_TYPE]).toBe('hard')
    expect(span.attributes[ATTR_PAGE_WIDGETS]).toBe(3)
    expect(span.attributes[ATTR_PAGE_WIDGETS_ERRORED]).toBe(0)
    expect(Number.isInteger(span.attributes[ATTR_PAGE_WIDGETS])).toBe(true)
    expect(span.status.code).toBe(SpanStatusCode.UNSET)
    expect(span.attributes[ATTR_PAGE_INCOMPLETE]).toBeUndefined()
    expect(span.attributes[ATTR_ABANDONED]).toBeUndefined()
    // from navigation start: the span's start is the document's time origin, not this test's "now".
    expect(span.startTime[0] * 1000 + span.startTime[1] / 1e6).toBeCloseTo(performance.timeOrigin, -1)
  })

  it('is a ROOT span, its own trace, even when another span is active where it starts', () => {
    context.setGlobalContextManager(new StackContextManager().enable())
    const parent = trace.getTracer('test').startSpan('some.active.span')
    context.with(trace.setSpan(context.active(), parent), () => {
      startPageReady({ navigation: 'in-app', route: ROUTE, startedAt: Date.now() }).abandoned({ errored: 0, widgets: 0 })
    })
    parent.end()
    const [span] = ready()
    expect(span).toBeDefined()
    expect(span.spanContext().traceId).not.toBe(parent.spanContext().traceId)
    expect((span as ReadableSpan & { parentSpanContext?: unknown }).parentSpanContext).toBeUndefined()
  })

  it('an in-app navigation: typed in-app, dated from the route change, one span per navigation', async () => {
    const page = render(<Page pathname='/' route={ROUTE} />)
    await tick()
    expect(ready()).toHaveLength(1)

    const before = Date.now()
    page.rerender(<Page pathname='/compositions/ns/other' route={ROUTE} />)
    await tick()
    expect(ready()).toHaveLength(2)
    const [, second] = ready()
    expect(second.attributes[ATTR_NAVIGATION_TYPE]).toBe('in-app')
    expect(second.startTime[0] * 1000 + second.startTime[1] / 1e6).toBeGreaterThanOrEqual(before - 1)
  })

  it('a widget that errored is resolved: counted as errored, never above the widgets, and the status stays UNSET', async () => {
    reads('success', 'error', 'error')
    render(<Page pathname='/' route={ROUTE} />)
    await tick()
    const [span] = ready()
    expect(span.attributes[ATTR_PAGE_WIDGETS]).toBe(3)
    expect(span.attributes[ATTR_PAGE_WIDGETS_ERRORED]).toBe(2)
    expect(Number(span.attributes[ATTR_PAGE_WIDGETS_ERRORED])).toBeLessThanOrEqual(Number(span.attributes[ATTR_PAGE_WIDGETS]))
    expect(span.status.code).toBe(SpanStatusCode.UNSET)
  })

  it('incomplete: at the cap, still on the page, the span ends AT THE CAP with incomplete=true and no abandoned flag', async () => {
    inFlight = 1
    reads('success', 'error')
    const page = render(<Page pathname='/other' route={ROUTE} />)
    await tick(PAGE_READY_CAP_MS - 100)
    expect(ready()).toHaveLength(0)
    await tick(200)
    const [span] = ready()
    expect(ready()).toHaveLength(1)
    expect(span.attributes[ATTR_PAGE_INCOMPLETE]).toBe(true)
    expect(span.attributes[ATTR_ABANDONED]).toBeUndefined()
    expect(span.attributes[ATTR_PAGE_WIDGETS]).toBe(2)
    expect(span.attributes[ATTR_PAGE_WIDGETS_ERRORED]).toBe(1)
    expect(span.status.code).toBe(SpanStatusCode.UNSET)
    const duration = span.duration[0] * 1000 + span.duration[1] / 1e6
    expect(duration).toBeCloseTo(PAGE_READY_CAP_MS, -1)

    // Leaving after the cap abandons nothing, and a late settle adds no second span.
    inFlight = 0
    page.rerender(<Page pathname='/other' route={ROUTE} />)
    await tick()
    page.unmount()
    expect(ready()).toHaveLength(1)
  })

  it('abandoned: the user leaves before it is ready, abandoned=true, never with incomplete, and the cap does not end it again', async () => {
    inFlight = 1
    const page = render(<Page pathname='/' route={ROUTE} />)
    await tick(500)
    page.unmount()
    const [span] = ready()
    expect(ready()).toHaveLength(1)
    expect(span.attributes[ATTR_ABANDONED]).toBe(true)
    expect(span.attributes[ATTR_PAGE_INCOMPLETE]).toBeUndefined()
    await tick(PAGE_READY_CAP_MS)
    expect(ready()).toHaveLength(1)
  })

  it('navigating away before it is ready abandons that span and starts the next one', async () => {
    inFlight = 1
    const page = render(<Page pathname='/a' route={ROUTE} />)
    await tick(100)
    page.rerender(<Page pathname='/b' route={ROUTE} />)
    await tick(100)
    expect(ready()).toHaveLength(1)
    expect(ready()[0].attributes[ATTR_ABANDONED]).toBe(true)
    inFlight = 0
    page.rerender(<Page pathname='/b' route={ROUTE} />)
    await tick()
    expect(ready()).toHaveLength(2)
    expect(ready()[1].attributes[ATTR_ABANDONED]).toBeUndefined()
  })

  it('no span without a templated route, and none while the route is unknown; it starts once the route is', async () => {
    const page = render(<Page pathname='/nowhere' route={null} />)
    await tick(PAGE_READY_CAP_MS + 100)
    page.unmount()
    expect(ready()).toHaveLength(0)

    const late = render(<Page pathname='/' route={null} />)
    await tick(100)
    expect(ready()).toHaveLength(0)
    late.rerender(<Page pathname='/' route={ROUTE} />)
    await tick()
    expect(ready()).toHaveLength(1)
  })

  it('the flags are real booleans true or absent, never false or a string', async () => {
    reads('success')
    const page = render(<Page pathname='/' route={ROUTE} />)
    await tick()
    page.unmount()
    for (const span of ready()) {
      for (const key of [ATTR_ABANDONED, ATTR_PAGE_INCOMPLETE]) {
        expect([undefined, true]).toContain(span.attributes[key])
      }
    }
  })

  it('always sends widgets together with widgets_errored, both as integers, on every way the span ends', async () => {
    reads()
    const done = render(<Page pathname='/' route={ROUTE} />)
    await tick()
    done.unmount()

    inFlight = 1
    const cut = render(<Page pathname='/b' route={ROUTE} />)
    await tick(100)
    cut.unmount()

    inFlight = 1
    reads('error')
    render(<Page pathname='/c' route={ROUTE} />)
    await tick(PAGE_READY_CAP_MS + 100)

    const spans = ready()
    expect(spans).toHaveLength(3)
    for (const span of spans.filter((one) => one.attributes[ATTR_ABANDONED] === undefined)) {
      expect(Number.isInteger(span.attributes[ATTR_PAGE_WIDGETS])).toBe(true)
      expect(Number.isInteger(span.attributes[ATTR_PAGE_WIDGETS_ERRORED])).toBe(true)
    }
    // An abandoned span carries the same pair: snowplow drops errored whenever widgets is missing or invalid beside it.
    const abandoned = spans.find((one) => one.attributes[ATTR_ABANDONED] === true) as ReadableSpan
    expect(Number.isInteger(abandoned.attributes[ATTR_PAGE_WIDGETS])).toBe(true)
    expect(Number.isInteger(abandoned.attributes[ATTR_PAGE_WIDGETS_ERRORED])).toBe(true)
  })

  it('never carries http.request.method or http.response.status_code (snowplow drops and counts them)', async () => {
    const page = render(<Page pathname='/' route={ROUTE} />)
    await tick()
    page.unmount()
    inFlight = 1
    const cut = render(<Page pathname='/b' route={ROUTE} />)
    await tick(50)
    cut.unmount()
    for (const span of ready()) {
      expect(span.attributes[ATTR_HTTP_REQUEST_METHOD]).toBeUndefined()
      expect(span.attributes[ATTR_HTTP_RESPONSE_STATUS_CODE]).toBeUndefined()
    }
  })
})
