import { SpanStatusCode, trace } from '@opentelemetry/api'
import { ATTR_HTTP_ROUTE } from '@opentelemetry/semantic-conventions'

import { COUNTED_SPAN_NAMES } from '../otel/spanContract'
import { ATTR_WIDGET_NAME, ATTR_WIDGET_NAMESPACE, ATTR_WIDGET_RESOURCE, widgetIdentityOfUrl } from '../otel/widgetIdentity'
import { CHANGES_TO_STOP, type ReadLoopReport } from '../utils/readKeyGuard'

export const READ_LOOP_SPAN = COUNTED_SPAN_NAMES.widgetReadLoop
export const READ_LOOP_TRACER = 'krateo-widget-read'
export const ATTR_READ_LOOP_PARAMS = 'krateo.read_loop.params'
export const ATTR_READ_LOOP_CHANGES = 'krateo.read_loop.changes'

/** What snowplow's ingest takes as a parameter name: a letter, then letters, digits, _ . -, at most 64 characters. */
const PLAIN_NAME = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/
/** At most this many names go out. */
export const MAX_SPAN_PARAMS = 8

/** The names that may leave the browser: plain ones only, each once, sorted, at most eight. Others are dropped here, not shipped. */
export const spanParamNames = (names: readonly string[]): string[] =>
  [...new Set(names.filter((name) => PLAIN_NAME.test(name)))].sort().slice(0, MAX_SPAN_PARAMS)

/**
 * One span, marked as a fault, when the read-loop guard stops a widget (utils/readKeyGuard), so that a platform notices it before
 * a person complains. Counted, not timed. Once per widget and page visit (`firstReport`), also when "Try again" starts the loop
 * again. The conditions are snowplow's (its intake allows one request per second and person).
 *
 * WHAT IT CARRIES: the widget's coordinates (resource, namespace, name: the attributes of the widget fetch span), `http.route`
 * as the router's TEMPLATED pattern (never the real path, which can hold a person's or a composition's name; the browser's own log
 * may carry the path, it stays with the person), the NAMES of the parameters that alternated as ONE list attribute (sorted, once
 * each, at most eight, plain names only; never their values) and the number of changes (an integer, 1 to `CHANGES_TO_STOP`, 25).
 * Status ERROR, no message, no events, no links, no user, session, value or URL.
 *
 * No templated route (the table not loaded, only the catch-all matches), no span: the same rule as `krateo.page.ready`.
 * Without a traces endpoint `@opentelemetry/api` hands back a no-op tracer and nothing happens.
 */
export const recordReadLoop = (report: ReadLoopReport, route: string | null): void => {
  if (route === null) { return }
  const identity = widgetIdentityOfUrl(new URL(report.widget, 'http://widget.invalid'))
  const span = trace.getTracer(READ_LOOP_TRACER).startSpan(READ_LOOP_SPAN, {
    attributes: {
      [ATTR_HTTP_ROUTE]: route,
      [ATTR_READ_LOOP_CHANGES]: Math.max(1, Math.min(CHANGES_TO_STOP, Math.trunc(report.changes))),
      [ATTR_READ_LOOP_PARAMS]: spanParamNames(report.names),
      ...(identity ? { [ATTR_WIDGET_NAME]: identity.name, [ATTR_WIDGET_NAMESPACE]: identity.namespace, [ATTR_WIDGET_RESOURCE]: identity.resource } : {}),
    },
  })
  span.setStatus({ code: SpanStatusCode.ERROR })
  span.end()
}
