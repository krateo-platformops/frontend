import { SpanStatusCode, trace } from '@opentelemetry/api'
import { ATTR_HTTP_ROUTE } from '@opentelemetry/semantic-conventions'

import { COUNTED_SPAN_NAMES } from '../otel/spanContract'

import type { LiveListOutcome } from './refreshSse'

export const LIVE_DROPPED_SPAN = COUNTED_SPAN_NAMES.liveListDropped
export const LIVE_DROPPED_TRACER = 'krateo-live-list'
export const ATTR_LIVE_ARMED = 'krateo.live.armed'
export const ATTR_LIVE_SUBSCRIBED = 'krateo.live.subscribed'
export const ATTR_LIVE_CAUSE = 'krateo.live.cause'

/** A page arms its parts one after the other and the list is sent again each time: only what it settles on is counted. */
export const SETTLE_MS = 5000

const pending = new Map<string, ReturnType<typeof setTimeout>>()
const sent = new Set<string>()

/**
 * One span, marked as a fault, for a page whose live-update list did not reach snowplow whole. Counted, not timed. It carries the templated route, how many parts asked, how many are
 * subscribed and why (`bytes`, `entries`: cut to snowplow's limit; `refused`: snowplow refused the list). No name, path
 * or value. A list that arrives whole before the page settles cancels the count. No templated route, no span.
 */
export const recordLiveList = ({ armed, cause, subscribed }: LiveListOutcome, route: string | null): void => {
  if (route === null) { return }
  clearTimeout(pending.get(route))
  pending.delete(route)
  if (!cause) { return }
  pending.set(route, setTimeout(() => {
    pending.delete(route)
    const seen = `${route}|${armed}|${subscribed}|${cause}`
    if (sent.has(seen)) { return }
    sent.add(seen)
    const span = trace.getTracer(LIVE_DROPPED_TRACER).startSpan(LIVE_DROPPED_SPAN, {
      attributes: { [ATTR_HTTP_ROUTE]: route, [ATTR_LIVE_ARMED]: armed, [ATTR_LIVE_CAUSE]: cause, [ATTR_LIVE_SUBSCRIBED]: subscribed },
    })
    span.setStatus({ code: SpanStatusCode.ERROR })
    span.end()
  }, SETTLE_MS))
}

/** Test-only. */
export const __resetLiveList = (): void => {
  pending.forEach((timer) => { clearTimeout(timer) })
  pending.clear()
  sent.clear()
}
