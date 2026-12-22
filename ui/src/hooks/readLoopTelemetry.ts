import { SpanStatusCode, trace } from '@opentelemetry/api'

import { ATTR_WIDGET_NAME, ATTR_WIDGET_NAMESPACE, ATTR_WIDGET_RESOURCE, widgetIdentityOfUrl } from '../otel/widgetIdentity'
import { COUNTED_SPAN_NAMES } from '../otel/spanContract'
import type { ReadLoopReport } from '../utils/readKeyGuard'

export const READ_LOOP_SPAN = COUNTED_SPAN_NAMES.widgetReadLoop
export const READ_LOOP_TRACER = 'krateo-widget-read'
export const ATTR_READ_LOOP_PAGE = 'krateo.read_loop.page'
export const ATTR_READ_LOOP_PARAMS = 'krateo.read_loop.params'
export const ATTR_READ_LOOP_CHANGES = 'krateo.read_loop.changes'

/**
 * One span, marked as a fault, when the read-loop guard stops a widget (utils/readKeyGuard), so that a platform notices it before
 * a person complains. Counted, not timed. Once per widget and page visit (the caller's `firstReport`).
 *
 * WHAT IT CARRIES: the widget's coordinates (resource, namespace, name: the same attributes as the widget fetch span), the page's
 * path WITHOUT its query, the NAMES of the parameters that alternated (not their values: they can be personal) and how many
 * changes there were. No identity, no extras, no keys. Like the other counted spans, snowplow forwards it only once its allowlist
 * names the span and the attributes (`krateo.widget.read.loop`); until then its ingest drops it per span. Without a traces
 * endpoint `@opentelemetry/api` hands back a no-op tracer and nothing happens.
 */
export const recordReadLoop = (report: ReadLoopReport): void => {
  const identity = widgetIdentityOfUrl(new URL(report.widget, 'http://widget.invalid'))
  const span = trace.getTracer(READ_LOOP_TRACER).startSpan(READ_LOOP_SPAN, {
    attributes: {
      [ATTR_READ_LOOP_CHANGES]: report.changes,
      [ATTR_READ_LOOP_PAGE]: report.page,
      [ATTR_READ_LOOP_PARAMS]: report.names.join(','),
      ...(identity ? { [ATTR_WIDGET_NAME]: identity.name, [ATTR_WIDGET_NAMESPACE]: identity.namespace, [ATTR_WIDGET_RESOURCE]: identity.resource } : {}),
    },
  })
  span.setStatus({ code: SpanStatusCode.ERROR, message: 'a widget kept changing its read key without anybody acting' })
  span.end()
}
