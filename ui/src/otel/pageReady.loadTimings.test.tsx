// @vitest-environment jsdom
/** The load timings ride on a HARD load's `krateo.page.ready` and on no other (loadTimings.ts). */
import { context, trace } from '@opentelemetry/api'
import { WebTracerProvider, type ReadableSpan, type SpanProcessor } from '@opentelemetry/sdk-trace-web'
import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { noteRoutesReady, noteSignedIn, resetLoadTimingsForTests } from './loadTimings'
import { ContractSpanProcessor, SPAN_NAMES } from './spanContract'
import { resetPageReadyForTests, usePageReadySpan } from './usePageReadySpan'

vi.mock('@tanstack/react-query', () => ({
  useIsFetching: () => 0,
  useQueryClient: () => ({ getQueryCache: () => ({ findAll: () => [] }) }),
}))

const ROUTE = '/compositions/:namespace/:name'
let recorded: ReadableSpan[] = []
const recorder = (): SpanProcessor => ({
  forceFlush: () => Promise.resolve(),
  onEnd: (span) => { recorded.push(span) },
  onStart: () => undefined,
  shutdown: () => Promise.resolve(),
})
const Page = ({ pathname }: { pathname: string }) => {
  usePageReadySpan(ROUTE, pathname)

  return null
}
const tick = async () => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5)
  })
}
const ready = () => recorded.filter((span) => span.name === SPAN_NAMES.pageReady)

beforeEach(() => {
  vi.useFakeTimers()
  recorded = []
  resetPageReadyForTests('/')
  resetLoadTimingsForTests()
  trace.disable()
  trace.setGlobalTracerProvider(new WebTracerProvider({ spanProcessors: [new ContractSpanProcessor(recorder(), 'https://portal.krateo.dev/content')] }))
})

afterEach(() => {
  vi.useRealTimers()
  trace.disable()
  context.disable()
})

describe('krateo.page.ready load timings', () => {
  it('a hard load carries the first line of our code and the routes as integers; the sign-in is absent when there was none', async () => {
    noteRoutesReady()
    const page = render(<Page pathname='/' />)
    await tick()
    const [span] = ready()
    expect(Number.isInteger(span.attributes['krateo.page.app_start_ms'])).toBe(true)
    expect(Number.isInteger(span.attributes['krateo.page.routes_ready_ms'])).toBe(true)
    expect(span.attributes['krateo.page.signed_in_ms']).toBeUndefined()
    expect(span.attributes['krateo.page.app_version']).toBe(__APP_VERSION__)
    page.unmount()
  })

  it('an in-app navigation carries none of them', async () => {
    noteRoutesReady()
    const page = render(<Page pathname='/' />)
    await tick()
    page.rerender(<Page pathname='/compositions/ns/other' />)
    await tick()
    const inApp = ready().find((span) => span.attributes['krateo.navigation.type'] === 'in-app')
    expect(inApp).toBeDefined()
    for (const key of ['app_start_ms', 'routes_ready_ms', 'signed_in_ms', 'program_bytes', 'program_cached']) {
      expect(inApp!.attributes[`krateo.page.${key}`]).toBeUndefined()
    }
    // The version is on every krateo.page.ready, the page switch too.
    expect(inApp!.attributes['krateo.page.app_version']).toBe(__APP_VERSION__)
  })

  describe('a document loaded at "/"', () => {
    const types = () => ready().map((span) => span.attributes['krateo.navigation.type'])

    it('the first page it lands on IS the hard load, named by that page, then the next page switch is in-app', async () => {
      resetPageReadyForTests('/')
      noteRoutesReady()
      const page = render(<Page pathname='/dashboard' />)
      await tick()
      expect(types()).toEqual(['hard'])
      expect(ready()[0].attributes['http.route']).toBe(ROUTE)
      // Dated from the real start of the document, not from the redirect.
      expect(ready()[0].startTime[0] * 1000 + ready()[0].startTime[1] / 1e6).toBeCloseTo(performance.timeOrigin, -1)
      page.rerender(<Page pathname='/compositions/ns/other' />)
      await tick()
      expect(types()).toEqual(['hard', 'in-app'])
      page.unmount()
    })

    it('a document that took a sign-in first does not turn the person typing a password into a hard load of minutes', async () => {
      resetPageReadyForTests('/')
      noteSignedIn()
      const page = render(<Page pathname='/dashboard' />)
      await tick()
      expect(types()).toEqual(['in-app'])
      expect(ready()[0].attributes['krateo.page.app_start_ms']).toBeUndefined()
      page.unmount()
    })

    it('a page that is not the landing address stays an in-app navigation, as before', async () => {
      resetPageReadyForTests('/some-page')
      const page = render(<Page pathname='/dashboard' />)
      await tick()
      expect(types()).toEqual(['in-app'])
      page.unmount()
    })

    it('a reload at a page is a hard load, and a page coming back from the back-forward cache (same document) is not one again', async () => {
      resetPageReadyForTests('/dashboard')
      const page = render(<Page pathname='/dashboard' />)
      await tick()
      page.rerender(<Page pathname='/other' />)
      await tick()
      page.rerender(<Page pathname='/dashboard' />)
      await tick()
      expect(types()).toEqual(['hard', 'in-app', 'in-app'])
      page.unmount()
    })
  })
})
