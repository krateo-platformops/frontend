/**
 * `krateo.page.ready`: one span per navigation, from the navigation to the moment every widget read the page started has
 * RESOLVED (success or error). It is the span behind "pages are ready in 2 s at p95".
 *
 * THE CONTRACT is frozen with snowplow (snowplow#1833) and the collector, so every rule below is theirs too:
 *
 * - SCOPE. One per navigation, a hard load and an in-app route change alike. `krateo.page.load` stays as it is (network and
 *   bundle) and is not replaced by this.
 * - START. `timeOrigin` for a hard load, the route change for an in-app navigation.
 * - STOP. Every widget read of the page settled, a failed read included: an errored widget is resolved, and the page is as ready
 *   as it will get.
 * - `http.route`. The TEMPLATED route, the same as `krateo.page.load` (route.ts). No templated route, no span.
 * - `krateo.navigation.type`: `hard` or `in-app`.
 * - `krateo.page.widgets` / `krateo.page.widgets_errored`: OTLP INTEGERS, errored never above widgets, ALWAYS BOTH and on every
 *   way the span ends (snowplow drops errored whenever widgets is missing or invalid beside it, snowplow#1834). They count the widget
 *   reads on screen when the span ends (the chrome around the page included: there is no page-scoped registry to tell them apart,
 *   and the same app-wide count is what `krateo.composition.open` waits on).
 * - `krateo.page.incomplete` = boolean `true`, ONLY when the cap (12 000 ms) fires with the user still on the page; the span then
 *   ends AT THE CAP, not when the stragglers finish.
 * - `krateo.interaction.abandoned` = boolean `true` when the user leaves before it is ready. NEVER with `incomplete`: a span that
 *   hit the cap while the user was still there is not an abandonment, and one the user left is not incomplete. First end wins.
 * - NO `http.request.method` and NO `http.response.status_code` on this span: snowplow drops and counts them (snowplow#1834).
 * - STATUS is UNSET, never ERROR: a widget that errored did not make the navigation fail, and ERROR would move the span into the
 *   error-rate SLI. The errored count is where that is read.
 *
 * Both flags are real booleans `true` or absent, never `false` or a string (the `ATTR_ABANDONED` note in spanContract.ts: a
 * mis-typed flag is forwarded without it and silently pollutes p95).
 */
import { trace } from '@opentelemetry/api'
import { ATTR_HTTP_ROUTE } from '@opentelemetry/semantic-conventions'

import {
  ATTR_ABANDONED,
  ATTR_APP_VERSION,
  ATTR_NAVIGATION_TYPE,
  ATTR_PAGE_INCOMPLETE,
  ATTR_PAGE_WIDGETS,
  ATTR_PAGE_WIDGETS_ERRORED,
  SPAN_NAMES,
} from './spanContract'

/** The cap, ms: a page not ready by then ends its span as incomplete. Part of the contract. */
export const PAGE_READY_CAP_MS = 12_000

export type NavigationType = 'hard' | 'in-app'

/** What was on screen when the span ended: the widget reads, and how many of them failed. */
export interface WidgetCounts {
  errored: number
  widgets: number
}

export interface PageReadySpan {
  /** The widgets have all resolved. */
  ready: (counts: WidgetCounts) => void
  /** The cap fired with the user still here. The span ends at the cap. */
  incomplete: (counts: WidgetCounts) => void
  /** The user left first. */
  abandoned: (counts: WidgetCounts) => void
}

/** Integers, errored not above widgets: the wire type is an OTLP int only for an integer number. */
const countsAttributes = ({ errored, widgets }: WidgetCounts) => {
  const total = Math.max(0, Math.trunc(widgets))

  return {
    [ATTR_PAGE_WIDGETS]: total,
    [ATTR_PAGE_WIDGETS_ERRORED]: Math.min(total, Math.max(0, Math.trunc(errored))),
  }
}

/**
 * `loadAttributes` is passed for a hard load only (otel/loadTimings.ts) and read when the span ends; an in-app navigation passes none.
 * Starts the span for a navigation to the templated `route`. `startedAt` is the epoch ms it dates from: `performance.timeOrigin`
 * for a hard load, now for an in-app one. The caller ends it exactly once; later ends are ignored (first end wins).
 */
export const startPageReady = ({ loadAttributes, navigation, route, startedAt }: { loadAttributes?: () => Record<string, boolean | number>; navigation: NavigationType; route: string; startedAt: number }): PageReadySpan => {
  // A ROOT span, its own trace, on a hard load and an in-app navigation alike: never the child of whatever span happens
  // to be active when the route resolves (snowplow's RUM ingest drops a child whose parent is not on its allowlist).
  const span = trace.getTracer('krateo-frontend').startSpan(SPAN_NAMES.pageReady, {
    attributes: {
      [ATTR_HTTP_ROUTE]: route,
      [ATTR_NAVIGATION_TYPE]: navigation,
      ...(typeof __APP_VERSION__ === 'string' && __APP_VERSION__ !== '' ? { [ATTR_APP_VERSION]: __APP_VERSION__ } : {}),
    },
    root: true,
    startTime: startedAt,
  })
  let ended = false
  const end = (finish: () => void) => {
    if (ended) { return }
    ended = true
    finish()
  }

  return {
    abandoned: (counts) => end(() => {
      span.setAttributes({ ...countsAttributes(counts), ...loadAttributes?.(), [ATTR_ABANDONED]: true })
      span.end()
    }),
    incomplete: (counts) => end(() => {
      span.setAttributes({ ...countsAttributes(counts), ...loadAttributes?.(), [ATTR_PAGE_INCOMPLETE]: true })
      span.end(startedAt + PAGE_READY_CAP_MS)
    }),
    ready: (counts) => end(() => {
      span.setAttributes({ ...countsAttributes(counts), ...loadAttributes?.() })
      span.end()
    }),
  }
}
