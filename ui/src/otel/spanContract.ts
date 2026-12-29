/**
 * The six span names the SLI is computed from, the spans exported outside it, and the processor
 * that enforces them (X5).
 *
 * THESE NAMES ARE A CONTRACT, not labels. The SLI query and the SLO dashboard key on them
 * literally, so renaming one is a breaking change for the consumer even though nothing here fails
 * to compile. The same is true of the BOUNDARIES recorded in docs/observability.md: moving where a
 * span starts or ends changes what the p95 claims, silently.
 *
 * WHY A PROCESSOR AND NOT JUST CAREFUL NAMING. snowplow's ingestion (snowplow#1015) accepts ONLY
 * the names it allowlists and drops everything else server-side. Auto-instrumented fetch spans are NOT
 * named any of them, so without a rename every span the portal produces is dropped — and dropped
 * invisibly: the browser sees a 2xx and nothing arrives. That is the failure this file exists to
 * prevent, and it is a failure this file ONCE CAUSED.
 *
 * THE SPAN IS IDENTIFIED BY ITS ATTRIBUTES, NOT ITS NAME, AND THAT IS THE WHOLE POINT (#588).
 * This used to match `/^HTTP [A-Z]+$/`, correct for instrumentation-fetch 0.219 and WRONG from
 * 0.223, where `_createSpan` sets `const name = normMethod` — the bare method, `GET`, per stable
 * semconv. The otel bump in #571 therefore silently stopped every fetch span being renamed, so
 * every one was dropped at `onEnd`.
 *
 * The tests did not catch it because they CONSTRUCTED `HTTP GET` by hand: the fixture and the
 * predicate shared the same wrong belief about what the library emits, so a control that broke the
 * predicate failed them exactly as it should and proved nothing about reality. A span name is the
 * library's presentation choice and it moves; `http.request.method` is a stable semantic convention
 * and is what actually means "this is an HTTP client span". Matching the attribute cannot drift
 * with a naming change, which is why the next bump will not repeat this.
 */
import {
  context,
  createContextKey,
  SpanStatusCode,
  type Attributes,
  type Context,
  type Span as ApiSpan,
  type SpanStatus,
} from '@opentelemetry/api'
import type { ReadableSpan, Span, SpanProcessor } from '@opentelemetry/sdk-trace-web'
import { ATTR_HTTP_REQUEST_METHOD, ATTR_HTTP_RESPONSE_STATUS_CODE, ATTR_HTTP_ROUTE, ATTR_URL_FULL } from '@opentelemetry/semantic-conventions'
// `http.url` is deprecated AND experimental on semconv's own surface, hence the `/incubating`
// subpath. Imported anyway rather than hand-typed: if semconv removes it in a minor, this file
// fails to BUILD, which is the loud version of the only other outcome — a legacy key quietly
// kept alive in a literal long after it means nothing.
import { ATTR_HTTP_URL } from '@opentelemetry/semantic-conventions/incubating'

import { widgetIdentityAttributesOf } from './widgetIdentity'

/** The six SLI span names. With `COUNTED_SPAN_NAMES`, the whole set `ContractSpanProcessor` exports. */
export const SPAN_NAMES = {
  /** A composition detail opened: navigation intent → every initial widget resolved. */
  compositionOpen: 'krateo.composition.open',
  /** A Form widget submitted: after validation (and confirm) → outcome rendered. */
  formSubmit: 'krateo.form.submit',
  /** Document load. Instrumented, but reported OUTSIDE the interaction SLO: it measures network
   *  and bundle size rather than anything the portal controls. */
  pageLoad: 'krateo.page.load',
  /** A page published: the write confirmed (the blast-radius Confirm, not the Publish press) →
   *  the provider's answer rendered (the change-request link, or the refusal). */
  pagePublish: 'krateo.page.publish',
  /** A page's READINESS, one per navigation (hard load and in-app): navigation start → every widget read the page started has
   *  resolved, success or error. The SLI's "pages are ready in 2 s at p95". Named and attributed as agreed with snowplow
   *  (#1833) and observability: see `pageReady.ts`. */
  pageReady: 'krateo.page.ready',
  /** One portal → snowplow request. The carrier of W3C traceparent, and the child that links an
   *  interaction to snowplow's own Server span. Ends with its response. A request the page
   *  ABORTED is not exported; one that got no response otherwise (network failure, timeout) is
   *  `ERROR` with no status code — see `widgetFetchExportOf`. */
  widgetFetch: 'krateo.widget.fetch',
} as const

export type SpanName = typeof SPAN_NAMES[keyof typeof SPAN_NAMES]

/**
 * Spans exported OUTSIDE the SLI: no SLI keys on them. Kept out of `SPAN_NAMES` so that set stays
 * exactly what the SLI is computed from. (The set is named for its first member, which is counted
 * rather than timed. `krateo.agentiko.a2a` is timed, but what it times is the agent's work, and no
 * interaction SLI is computed from it.)
 *
 * `krateo.agentiko.claim.unbacked` — one per reply that claims an action its turn did not back
 * (`components/Agentiko/claimTelemetry.ts`). Counted, not timed: its duration means nothing. Name
 * and attributes agreed with snowplow 2026-11; its ingest forwards the span only once its allowlist
 * names it, and drops it until then (per span, as `dropped_name`: the rest of the batch is
 * unaffected).
 *
 * `krateo.agentiko.a2a` — one portal → Agentiko JSON-RPC call: the auto fetch span ITSELF, renamed
 * by `ContractSpanProcessor` when it is a POST whose URL sits under the configured A2A base
 * (`AGENTIKO_API_BASE_URL`, same-origin only — see `agentikoA2aPrefixOf` in tracing.ts). Because it is the same span, its
 * context IS the `traceparent` the request carried, so the gateway's `POST /api/a2a/*` span finds
 * its parent stored instead of dangling. No separate span is started. Its attributes are exactly
 * the ones `a2aAttributesOf` keeps. Name, attributes and values agreed with snowplow 2026-11
 * (snowplow#1398), whose ingest allowlists the same name.
 *
 * ITS BOUNDARY, which is NOT "time to stream start". It starts when `fetch` is called and ends when
 * the instrumentation has read the response BODY to its end: instrumentation-fetch 0.223's
 * `onSuccess` clones the response and drains the clone before ending the span, rather than ending
 * it when the headers resolve. So for `message/stream` it measures the WHOLE streamed turn, request
 * → last SSE byte. A body that errors mid-way (the rail's AbortController, a dropped connection)
 * ends the span at that moment through the library's error path, which records
 * `http.response.status_code` 0 even though a 200 had arrived. The export drops that 0, and the
 * status says why it ended (`a2aStatusOf`): UNSET when the user aborted it, ERROR when the network
 * or the stream failed. A tab closed mid-stream never ends it, so nothing is exported.
 * spanContract.fetch.test.ts pins this against the installed library: a bump that changes where the
 * span ends fails there, because moving a boundary silently changes what the duration claims.
 */
export const COUNTED_SPAN_NAMES = {
  agentikoA2a: 'krateo.agentiko.a2a',
  agentikoClaimUnbacked: 'krateo.agentiko.claim.unbacked',
  /** A page whose live-update list did not reach snowplow whole (hooks/liveListTelemetry.ts): counted, marked as an error. Agree it with snowplow's allowlist before relying on it. */
  liveListDropped: 'krateo.live.list.dropped',
  /** A widget the read-loop guard stopped (hooks/readLoopTelemetry.ts): counted, marked as an error. Agree it with snowplow's allowlist before relying on it. */
  widgetReadLoop: 'krateo.widget.read.loop',
} as const

const ACCEPTED: ReadonlySet<string> = new Set([...Object.values(SPAN_NAMES), ...Object.values(COUNTED_SPAN_NAMES)])

/**
 * Marks a span the user navigated away from. Excluded from the latency SLI, not dropped.
 *
 * SNOWPLOW ENFORCES THIS NARROWLY, agreed 2026-11-01 — the ingest accepts it
 *
 *   ONLY as boolean `true`, and
 *   ONLY on krateo.composition.open, krateo.form.submit and krateo.page.publish.
 *
 * SNOWPLOW DROPS THE ATTRIBUTE, NOT THE SPAN. A span carrying `false`, a string, or this flag on
 * any other span name is still FORWARDED — without the attribute — and
 * `snowplow_rum_ingest_attributes_dropped_total` goes up by one. Same rule as any other non-allowlisted
 * attribute. (An earlier version of this comment said the span was discarded and the interaction
 * lost from the SLI. That was wrong, and wrong in the reassuring direction.)
 *
 * So `false` is not destructive — its effect is identical to absence, and the span counts in p95.
 * Still never emit it: it carries nothing and spends a drop-counter increment saying so.
 *
 * THE CASE TO FEAR IS THE OPPOSITE ONE. A genuinely abandoned interaction whose flag is mis-typed —
 * the string `"true"`, or `false` by mistake — is forwarded WITHOUT the flag, so it silently
 * pollutes p95 with a duration that measures when someone left. Nothing fails, nothing is missing,
 * and the latency number is quietly wrong. The only visible trace is that counter, which is why
 * snowplow counts rather than ignores. Emit a real boolean `true` or emit nothing.
 *
 * Not on krateo.widget.fetch (a child, not an interaction) and not on krateo.page.load (already
 * reported outside the interaction SLO — it measures network and bundle size).
 *
 * WHY AN ATTRIBUTE AND NOT A SPAN STATUS: an abandoned interaction did not fail. `StatusCode.ERROR`
 * would move it into the error-rate SLI, which is a worse distortion than the one it fixes. It
 * still counts for throughput; it must only be excluded from p95, because its duration measures
 * when someone left rather than when the portal finished.
 *
 * NOTHING EMITS THIS YET. The three interaction spans are part 2 (X5 session 2). snowplow is
 * allowlisting it ahead of that, knowing it will carry no traffic until then.
 */
export const ATTR_ABANDONED = 'krateo.interaction.abandoned'

/** `krateo.page.ready`'s attributes (pageReady.ts), a contract with snowplow's ingest and the collector. */
export const ATTR_NAVIGATION_TYPE = 'krateo.navigation.type'
export const ATTR_PAGE_WIDGETS = 'krateo.page.widgets'
export const ATTR_PAGE_WIDGETS_ERRORED = 'krateo.page.widgets_errored'
export const ATTR_PAGE_INCOMPLETE = 'krateo.page.incomplete'
/** The app's own version (package.json, as the build inlined it) on EVERY `krateo.page.ready`, first load and page switch: the resource's `service.version` does not get through snowplow's intake, this attribute does. Absent when the build did not inline one. */
export const ATTR_APP_VERSION = 'krateo.page.app_version'
/** Hard loads only (otel/loadTimings.ts, which holds them so that it can be the first of our own modules to run, with no import): whole milliseconds since the time origin, bytes, and a boolean. A value not known is absent, never 0. */
export { ATTR_APP_START_MS, ATTR_PROGRAM_BYTES, ATTR_PROGRAM_CACHED, ATTR_ROUTES_READY_MS, ATTR_SIGNED_IN_MS } from './loadTimings'

/**
 * `http.request.method` — the stable-semconv attribute every HTTP client span carries — and
 * `http.route`, below, both IMPORTED FROM THE CONVENTION PACKAGE rather than written out.
 *
 * This file's whole subject is that a span's NAME is the library's presentation choice and moves,
 * while the semantic attribute does not. Spelling the attribute by hand would reintroduce exactly
 * the drift the predicate exists to survive: a literal outlives its meaning silently, which is
 * what #589 was.
 */

/**
 * An auto-instrumented HTTP client span: one carrying the semconv method attribute that is not
 * already one of ours.
 *
 * Deliberately NOT a name test — see the file header. The `ACCEPTED` guard matters: a renamed
 * `krateo.widget.fetch` still carries the attribute, and `onStart` must not treat a span it has
 * already named as a fresh candidate.
 *
 * `attributes?.` is load-bearing, not defensive noise. `onStart` runs for EVERY span the SDK
 * creates, including ones a manual `startSpan` made with no attributes at all — and a predicate
 * that throws in `onStart` takes the tracer down rather than losing one span. Caught by running
 * this file's tests alongside the hand-built fixtures in spanContract.test.ts, which is the only
 * reason it was caught before shipping.
 */
const isAutoHttpSpan = (span: Span): boolean =>
  !ACCEPTED.has(span.name) && typeof span.attributes?.[ATTR_HTTP_REQUEST_METHOD] === 'string'

/**
 * THE URL KEYS THIS FILE READS. One array, because it is one contract.
 *
 * Both `redactUrlAttributes` (write side) and `urlOf` (read side) walk this list, and they used to
 * each carry their own copy of the literal — so the two could disagree about which key a span's URL
 * lives under while both compiled and both passed. Same shape of defect as #588: a belief about the
 * library held in a literal, in more than one place, with nothing checking it against the library.
 *
 * `url.full` is what the INSTALLED instrumentation actually emits — instrumentation-fetch 0.223's
 * `_createSpan` sets `ATTR_URL_FULL`, and instrumentation-xml-http-request does the same. (An
 * earlier comment here claimed `http.url` was "what the installed instrumentation emits". That was
 * wrong; nothing in either package has written `http.url` since the stable-semconv move.)
 *
 * `http.url` is kept for the older convention, so a pin to an earlier instrumentation still works.
 * Order is read-preference and is NOT load-bearing — a span carries one or the other.
 *
 * WHY THIS IS PINNED BY A TEST AND NOT ONLY BY A COMMENT: if a bump moves the URL to a THIRD key,
 * `urlOf` returns null, `spanUnder` returns false, and every `krateo.widget.fetch` span is
 * dropped before export — invisibly, with a green suite. spanContract.instrumentation.test.ts
 * asserts the installed instrumentation's URL key is a member of this array, so that bump fails a
 * test instead.
 */
export const URL_ATTRS = [ATTR_HTTP_URL, ATTR_URL_FULL] as const

/**
 * Is `url` under `prefix`, matching at a PATH BOUNDARY?
 *
 * A bare `startsWith` is wrong and the mistake is easy to miss: with a prefix of
 * `https://portal.krateo.dev/content`, a bare prefix test also matches
 * `https://portal.krateo.dev/contentious/call` — a different path that happens to share the first
 * seven characters of its segment. Same family as matching a host by prefix and admitting
 * `portal.krateo.dev.evil.test`. So the URL must equal the prefix or continue with `/`.
 */
const underPrefix = (url: string, prefix: string): boolean =>
  url === prefix || url.startsWith(`${prefix}/`) || url.startsWith(`${prefix}?`)

/** Set by `redactUrlAttributes`: the path relative to the snowplow base, with no query. */
export const ATTR_ROUTE: typeof ATTR_HTTP_ROUTE = ATTR_HTTP_ROUTE

/**
 * Replace a span's raw URL attributes with a query-free path, and record the route.
 *
 * Called from the instrumentations' `applyCustomAttributesOnSpan`, which is the ONLY point where
 * the span is still mutable — by the time the contract processor sees it on `onEnd` the attributes
 * are frozen behind a `ReadableSpan`.
 *
 * WHY THE QUERY MUST GO HERE rather than at the server. `?extras={…}` carries whatever the user
 * filtered or searched for, and a page name is not ours to ship. snowplow allowlists attributes
 * independently, but a value it would reject is a value the browser should not have sent — the
 * only copy that never leaks is the one never transmitted.
 */
export const redactUrlAttributes = (span: ApiSpan, snowplowPrefix: string | null): void => {
  // `applyCustomAttributesOnSpan` hands us the API Span, which exposes no attribute getter, so the
  // raw URL is read through the SDK shape the web instrumentations actually pass.
  const readable = span as unknown as { attributes?: Record<string, unknown> }
  let raw: string | null = null
  for (const key of URL_ATTRS) {
    const value = readable.attributes?.[key]
    if (typeof value === 'string' && value.length > 0) {
      raw = value
      break
    }
  }
  if (raw === null) {
    return
  }

  let withoutQuery = raw
  try {
    const url = new URL(raw, window.location.origin)
    withoutQuery = `${url.origin}${url.pathname}`
    if (snowplowPrefix !== null && underPrefix(withoutQuery, snowplowPrefix)) {
      const route = withoutQuery.slice(snowplowPrefix.length) || '/'
      span.setAttribute(ATTR_ROUTE, route)
    }
  } catch {
    // Unparseable: strip from the first `?` so a query cannot survive a URL we cannot parse.
    withoutQuery = raw.split('?')[0]
  }

  for (const key of URL_ATTRS) {
    if (typeof readable.attributes?.[key] === 'string') {
      span.setAttribute(key, withoutQuery)
    }
  }
}

/**
 * The URL attribute auto-instrumentation records — read through the shared `URL_ATTRS`, so this
 * cannot drift from the write side in `redactUrlAttributes`. A bump that moves the URL to a key
 * outside that list turns every span into "origin unknown", which drops them all; the pin against
 * the installed instrumentation lives in spanContract.instrumentation.test.ts.
 */
const urlOf = (span: Pick<ReadableSpan, 'attributes'>): string | null => {
  for (const key of URL_ATTRS) {
    const value = span.attributes[key]
    if (typeof value === 'string' && value.length > 0) {
      return value
    }
  }
  return null
}

/** True when the span's URL sits under `prefix` (path boundary). No prefix, or no URL: false. */
const spanUnder = (span: Pick<ReadableSpan, 'attributes'>, prefix: string | null): boolean => {
  if (prefix === null) {
    return false
  }
  const url = urlOf(span)
  if (url === null) {
    // No URL attribute: we cannot tell whose request it was, and "cannot tell" must not read as
    // "ours". Dropping is the honest choice — the alternative exports spans of unknown origin.
    return false
  }
  try {
    return underPrefix(new URL(url, window.location.origin).href, prefix)
  } catch {
    return false
  }
}

/**
 * `http.route` on every `krateo.agentiko.a2a` span: ALWAYS this literal template, never the
 * concrete path. THIS constant is the guarantee: snowplow's ingest (snowplow#1398/#1403) checks the
 * route's SYNTAX only — no query string, no %-escapes, no token-shaped segment, absolute path — so it
 * would accept a concrete `/api/a2a/<ns>/<agent>`; it does not enforce the template. And every
 * distinct value would be its own metric series. The concrete path also names the namespace and the agent, which the
 * template deliberately does not. The same value whether the configured base is the gateway's
 * `…/api/a2a/<ns>/<agent>` or the same-origin nginx location `/<agent>`, because nginx rewrites the
 * latter to the former and the template describes the request the gateway serves.
 */
export const A2A_ROUTE = '/api/a2a/{namespace}/{agent}'

/** The JSON-RPC method of the A2A request a `krateo.agentiko.a2a` span measures. Optional. */
export const ATTR_A2A_METHOD = 'krateo.a2a.method'

/**
 * The values `krateo.a2a.method` may carry: a CLOSED enum agreed with snowplow (snowplow#1398),
 * which drops and counts any other value. `tasks/resubscribe` is in it because the transport really
 * sends it, to resume a dropped stream (#106). Any other method — one a future transport adds — is
 * OMITTED rather than sent, and the span is still exported without it. Adding a value here without
 * snowplow adding it too sends a value the ingest drops and counts.
 */
export const A2A_METHODS: ReadonlySet<string> = new Set(['message/send', 'message/stream', 'tasks/get', 'tasks/resubscribe'])

/**
 * Only the agent's JSON-RPC calls are A2A spans, and every one of them is a POST. Anything else
 * under the A2A base — the rail's availability probe, a GET on every page load and window focus —
 * is not an agent turn, and is left exactly as before: renamed `krateo.widget.fetch` and dropped at
 * `onEnd` for not being under the snowplow base.
 */
const A2A_HTTP_METHOD = 'POST'

/**
 * Where the transport's JSON-RPC method travels to the processor: the ACTIVE CONTEXT at the moment
 * `fetch` is called, which is the parent context the SDK hands `onStart` for the span the fetch
 * instrumentation creates inside that call.
 *
 * Why not read the request body: the body is the user's message, and parsing it to find one field
 * means the telemetry path reading content it must never ship. The transport knows the method
 * because it wrote it; it says so here instead.
 */
const A2A_METHOD_KEY = createContextKey('krateo.a2a.method')

/**
 * Run `fn` — the transport's `fetch` call — with its JSON-RPC method on the active context, so the
 * A2A span that call creates records it. Without a registered tracer (telemetry off) the context
 * API is a no-op passthrough, so this costs nothing on an install that does not collect traces.
 */
export const withA2aMethod = <T>(method: string, fn: () => T): T =>
  context.with(context.active().setValue(A2A_METHOD_KEY, method), fn)

/** The method on a context, when it is one of the agreed values; otherwise nothing. */
const a2aMethodOf = (ctx: Context): string | null => {
  const value = ctx.getValue(A2A_METHOD_KEY)
  return typeof value === 'string' && A2A_METHODS.has(value) ? value : null
}

/** The attributes copied from the span as the instrumentation recorded them. */
const A2A_COPIED = [ATTR_HTTP_REQUEST_METHOD] as const

/**
 * A status code an HTTP response can carry: 100–599, which is also what snowplow's ingest accepts.
 *
 * What it rules out in practice is the 0 instrumentation-fetch writes when NO complete response was
 * read: a network failure, or a body that errored or was aborted mid-stream (its error path calls
 * `_endSpan` with `status: error.status || 0`). That 0 is not a status, it is the absence of one.
 */
const isHttpStatus = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599

/**
 * The ONLY attributes a `krateo.agentiko.a2a` span exports: `http.request.method`,
 * `http.response.status_code` (only when it is an HTTP status — see `a2aStatusOf`), `http.route`
 * (the template) and, when it is an agreed value, `krateo.a2a.method`.
 *
 * An ALLOWLIST, built fresh, rather than a list of things to strip. Everything else the
 * instrumentation recorded goes: `url.full` (it names the namespace and agent; `redactUrlAttributes`
 * already took its query), `server.address`, `server.port`, `error.type`,
 * `http.request.method_original`, and whatever a future instrumentation adds. A strip list would
 * export the next new attribute by default; this exports nothing it was not told to. The request's
 * headers and body never become attributes at all — instrumentation-fetch does not record them.
 */
export const a2aAttributesOf = (attributes: Attributes): Attributes => {
  const kept: Attributes = { [ATTR_HTTP_ROUTE]: A2A_ROUTE }
  for (const key of A2A_COPIED) {
    if (attributes[key] !== undefined) {
      kept[key] = attributes[key]
    }
  }
  const status = attributes[ATTR_HTTP_RESPONSE_STATUS_CODE]
  if (isHttpStatus(status)) {
    kept[ATTR_HTTP_RESPONSE_STATUS_CODE] = status
  }
  const method = attributes[ATTR_A2A_METHOD]
  if (typeof method === 'string' && A2A_METHODS.has(method)) {
    kept[ATTR_A2A_METHOD] = method
  }
  return kept
}

/** True when the span recorded an HTTP status: a response was read to its end. */
const gotResponse = (span: Pick<ReadableSpan, 'attributes'>): boolean =>
  isHttpStatus(span.attributes[ATTR_HTTP_RESPONSE_STATUS_CODE])

/**
 * Set on a fetch span whose request was ABORTED — by `markAbortedFetch`, from the instrumentation's
 * `applyCustomAttributesOnSpan` — and read by the processor at `onEnd`. INTERNAL: it never leaves
 * the browser. An aborted `krateo.widget.fetch` is dropped whole, and `a2aAttributesOf` is an
 * allowlist that does not name it.
 */
const ATTR_ABORTED_INTERNAL = 'krateo.internal.fetch.aborted'

/**
 * The span event instrumentation-xml-http-request adds when an XHR is aborted (its `EventNames.
 * EVENT_ABORT`, which the package does not export). XHR records the abort ITSELF, so for an XHR span
 * this event is the signal; spanContract.fetch.test.ts aborts a real XHR and fails if the name moves.
 */
const XHR_ABORT_EVENT = 'abort'

/**
 * Was this request ABORTED by the page (an AbortController, e.g. a request cancelled because the
 * user navigated away), as opposed to failing on the network?
 *
 * NOT DECIDED FROM THE STATUS CODE. instrumentation-fetch writes 0 for both, so a 0 cannot tell
 * them apart. Each library's own record of the abort is used instead:
 *
 *   - fetch: the REJECTION. The instrumentation hands it to `applyCustomAttributesOnSpan` as
 *     `result` on its error path, and an aborted fetch rejects with a DOMException named
 *     `AbortError` (its signal's default abort reason). `markAbortedFetch` records that.
 *   - XHR: the `abort` span event the instrumentation adds from the XHR's own `abort` event.
 *
 * A TIMEOUT IS NOT AN ABORT, even when it is implemented with an AbortController: it is an outcome
 * (the server did not answer in time). `AbortSignal.timeout()` rejects with `TimeoutError`, and the
 * portal's own abort-based timeouts (`fetchWithTimeout`, `readCrd`) abort with a `TimeoutError`
 * reason for the same reason, so a timeout is exported as a failure rather than vanishing.
 */
const wasAborted = (span: ReadableSpan): boolean =>
  span.attributes[ATTR_ABORTED_INTERNAL] === true || span.events.some(({ name }) => name === XHR_ABORT_EVENT)

/**
 * Record, on a fetch span still mutable in `applyCustomAttributesOnSpan`, that its request was
 * aborted. `result` is what the instrumentation passes: the `Response`, or the rejection on its
 * error path (a rejected fetch, or a body that errored mid-read).
 */
export const markAbortedFetch = (span: ApiSpan, result: unknown): void => {
  if (typeof result === 'object' && result !== null && (result as { name?: unknown }).name === 'AbortError') {
    span.setAttribute(ATTR_ABORTED_INTERNAL, true)
  }
}

/**
 * The fetch instrumentation's `applyCustomAttributesOnSpan`, as tracing.ts installs it: route
 * template in and raw URL out (`redactUrlAttributes`), and the abort recorded (`markAbortedFetch`).
 * One function, so the tests drive the hook production runs rather than a copy of it.
 */
export const fetchSpanHook = (snowplowPrefix: string | null) =>
  (span: ApiSpan, _request: unknown, result: unknown): void => {
    redactUrlAttributes(span, snowplowPrefix)
    markAbortedFetch(span, result)
  }

/**
 * The status a span exports when NO response was read: `ERROR`, with no status code.
 *
 * instrumentation-fetch 0.223 writes `http.response.status_code` 0 on its error path and sets
 * `ERROR` only for `status >= 400`, so a request that never got an answer arrives UNSET — the shape
 * the consumer reads as a success. And snowplow accepts a status code only in 100–599, so it drops
 * that 0 and counts a contract violation. `ERROR` with no status code is the shape the SLI already
 * counts as a failure (`krateo.sli.error`: "5xx, or ERROR with no status code",
 * docs/observability.md), which is what an unanswered request is. The library's own `ERROR` is kept
 * where it set one (XHR's error and timeout paths, with their message).
 */
const noResponseStatus = (span: ReadableSpan): SpanStatus => {
  if (span.status.code === SpanStatusCode.ERROR) {
    return span.status
  }
  return { code: SpanStatusCode.ERROR }
}

/** The span's attributes without a status code that is not an HTTP status (the 0 above). */
const withoutNonHttpStatus = (attributes: Attributes): Attributes => {
  const { [ATTR_HTTP_RESPONSE_STATUS_CODE]: status, ...rest } = attributes
  return isHttpStatus(status) ? attributes : rest
}

/**
 * The same ended span with only `attributes` and `status` replaced. Everything else — above all
 * `spanContext`, which is the traceparent the request carried, and the parent — is the original's,
 * read through. This copy is the only way to change either: by `onEnd` the span is a read-only
 * `ReadableSpan`, and the 0 is written after the last hook that could still mutate it
 * (`applyCustomAttributesOnSpan` runs before `_endSpan` adds the final attributes).
 *
 * Every `ReadableSpan` field is written out, so if the SDK adds one this stops COMPILING rather than
 * exporting a span with the new field silently missing.
 */
const exportedAs = (span: ReadableSpan, attributes: Attributes, status: SpanStatus): ReadableSpan => ({
  attributes,
  droppedAttributesCount: span.droppedAttributesCount,
  droppedEventsCount: span.droppedEventsCount,
  droppedLinksCount: span.droppedLinksCount,
  duration: span.duration,
  endTime: span.endTime,
  ended: span.ended,
  events: span.events,
  instrumentationScope: span.instrumentationScope,
  kind: span.kind,
  links: span.links,
  name: span.name,
  parentSpanContext: span.parentSpanContext,
  resource: span.resource,
  spanContext: () => span.spanContext(),
  startTime: span.startTime,
  status,
})

/**
 * The status a `krateo.agentiko.a2a` span exports:
 *
 *   - a response was read (2xx/4xx/5xx) → the library's own, unchanged;
 *   - the USER aborted it (Stop, a new thread, navigating away — recognised as `wasAborted` is)
 *     → UNSET. Not ERROR: the SLI derives `krateo.sli.error` as "5xx, or ERROR with no status code"
 *     for every forwarded span, so an ERROR here would count each Stop as an agent error;
 *   - any other failure (network, a stream that broke mid-way, a `TimeoutError`) → ERROR.
 */
const a2aStatusOf = (span: ReadableSpan): SpanStatus => {
  if (gotResponse(span)) {
    return span.status
  }
  if (wasAborted(span)) {
    return { code: SpanStatusCode.UNSET }
  }
  return noResponseStatus(span)
}

/**
 * A `krateo.agentiko.a2a` span as exported: the allowlisted attributes and `a2aStatusOf`.
 *
 * Unlike `krateo.widget.fetch`, an ABORTED A2A request is still EXPORTED (UNSET, no status code):
 * it carries the join between the portal and the agent's trace, which is the reason this span
 * exists, and the turn it started may well have run server-side.
 */
const a2aExportOf = (span: ReadableSpan): ReadableSpan =>
  exportedAs(span, a2aAttributesOf(span.attributes), a2aStatusOf(span))

/**
 * A `krateo.widget.fetch` span as exported, or null when it must not be (decided with the SLI owner):
 *
 *   - a response was read (any status, 200 or 503) → UNCHANGED, the very same span object;
 *   - ABORTED → null: an abort is the page withdrawing the question, not a request outcome, and an
 *     UNSET span with no status would otherwise count as a success;
 *   - any other failure (network, timeout) → `ERROR` with no status code.
 */
const widgetFetchExportOf = (span: ReadableSpan): ReadableSpan | null => {
  if (gotResponse(span)) {
    return span
  }
  if (wasAborted(span)) {
    return null
  }
  return exportedAs(span, withoutNonHttpStatus(span.attributes), noResponseStatus(span))
}

/**
 * Renames auto-instrumented portal → snowplow requests to `krateo.widget.fetch`, and DROPS every
 * other span the contract does not name. A `krateo.widget.fetch` that got no response is dropped
 * when the page aborted it, and otherwise exported as `ERROR` with no status code
 * (`widgetFetchExportOf`).
 *
 * Dropping client-side rather than letting snowplow drop it is deliberate: the ingestion has a
 * size cap and a per-user rate limit, so an unexportable span still costs budget a real one needs.
 *
 * MATCHED ON A PREFIX, NOT AN ORIGIN. An origin check is right only where snowplow has an origin
 * of its own. On a same-origin install — demo-cluster serves portal, snowplow and authn all from
 * `portal.krateo.dev` — "same origin as snowplow" is also true of authn calls and of the SPA's own
 * `/config/config.json`, so an origin check would rename and export those as widget fetches. The
 * prefix `https://portal.krateo.dev/content` is what identifies a snowplow call. It is the same
 * derivation the propagator uses, so "we propagate here" and "we export from here" cannot drift.
 *
 * AND renames auto-instrumented portal → Agentiko JSON-RPC calls to `krateo.agentiko.a2a`: the
 * same attribute test, a POST to a URL under `agentikoA2aPrefix` instead (a GET there, the rail's
 * availability probe, is not a call and stays dropped). That prefix is null — and A2A requests
 * stay exactly as before, renamed `krateo.widget.fetch` and dropped at `onEnd` for not being under
 * the snowplow base — when no A2A base is configured or it is on another origin (tracing.ts).
 */
export class ContractSpanProcessor implements SpanProcessor {
  private readonly inner: SpanProcessor
  private readonly snowplowPrefix: string | null
  private readonly agentikoA2aPrefix: string | null

  constructor(inner: SpanProcessor, snowplowPrefix: string | null, agentikoA2aPrefix: string | null = null) {
    this.inner = inner
    this.snowplowPrefix = snowplowPrefix
    this.agentikoA2aPrefix = agentikoA2aPrefix
  }

  forceFlush(): Promise<void> {
    return this.inner.forceFlush()
  }

  /**
   * The rename happens on START, not on END.
   *
   * `ReadableSpan.name` is read-only, so by `onEnd` the name cannot be changed — only the mutable
   * `Span` handed to `onStart` can be renamed, via `updateName`. Attempting it at the end is the
   * obvious implementation and silently does nothing.
   *
   * The A2A test needs the URL at START, and has it: instrumentation-fetch passes `url.full` in the
   * `startSpan` attributes, and the SDK sets those before calling `onStart`. `krateo.a2a.method` is
   * set here too, because `parentContext` — where the transport put it — exists only here.
   */
  onStart(span: Span, parentContext: Context): void {
    if (isAutoHttpSpan(span)) {
      if (span.attributes[ATTR_HTTP_REQUEST_METHOD] === A2A_HTTP_METHOD && spanUnder(span, this.agentikoA2aPrefix)) {
        span.updateName(COUNTED_SPAN_NAMES.agentikoA2a)
        const method = a2aMethodOf(parentContext)
        if (method !== null) {
          span.setAttribute(ATTR_A2A_METHOD, method)
        }
      } else {
        span.updateName(SPAN_NAMES.widgetFetch)
        // Which widget (widgetIdentity.ts): set here because the context the caller put it on is
        // only visible at start. Absent for any other fetch the portal makes under snowplow.
        span.setAttributes(widgetIdentityAttributesOf(parentContext))
      }
    }
    this.inner.onStart(span, parentContext)
  }

  onEnd(span: ReadableSpan): void {
    if (!ACCEPTED.has(span.name)) {
      return
    }
    // A renamed fetch span is only ours if it went to a backend we export for. A fetch to a static
    // asset or a third party carries no traceparent and must not be exported either.
    if (span.name === SPAN_NAMES.widgetFetch) {
      if (!spanUnder(span, this.snowplowPrefix)) {
        return
      }
      const exported = widgetFetchExportOf(span)
      if (exported !== null) {
        this.inner.onEnd(exported)
      }
      return
    }
    if (span.name === COUNTED_SPAN_NAMES.agentikoA2a) {
      // The same rule, against the A2A base — checked BEFORE the allowlist below drops the URL.
      if (!spanUnder(span, this.agentikoA2aPrefix)) {
        return
      }
      this.inner.onEnd(a2aExportOf(span))
      return
    }
    this.inner.onEnd(span)
  }

  shutdown(): Promise<void> {
    return this.inner.shutdown()
  }
}
