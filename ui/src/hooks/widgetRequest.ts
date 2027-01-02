/**
 * ONE WIDGET READ, outside React: the request a widget's query makes, its cache key, and the fetch.
 *
 * WHY THIS EXISTS (prefetch children on answer, approved 2026-11-22). useWidgetQuery used to
 * assemble its URL, key and fetch inside the hook, so nothing else could make the SAME read. A parent
 * that wants its children's answers in flight before it renders (hooks/prefetchChildren.ts) must put
 * them under exactly the key, and fetch them exactly the way, the child's own query will: a key that
 * differs in one byte is a second read of the same widget. So the read lives here, and both the hook
 * and the prefetcher call it.
 *
 * It imports nothing that can reach the token: the transport in hand carries the credential, if any
 * (transport/widgetTransport.ts, tokenReach.test.ts).
 */
import { widgetIdentityOfUrl, withWidgetIdentity } from '../otel/widgetIdentity'
import type { TransportFetch, WidgetTransport } from '../transport/widgetTransport'
import type { Widget } from '../types/Widget'
import { noteServerDate } from '../utils/clock'
import { SESSION_DAY_EXTRA, sessionDayWanted } from '../utils/sessionPick'
import { SNOWPLOW_CALL_PATH } from '../utils/utils'

import { olderResponseSeconds, REFRESH_HEADER_DIGEST, REFRESH_HEADER_KEY } from './refreshRecords'
import { markAnswerDropped, markDayLikeWidget, markPartUnserved, markReadUnanswered, noteAccepts, recordRefreshHeaders, recordRefusedRead, recordUnansweredDay, sessionDayWidgetId } from './refreshSse'

/**
 * The server answered 200 with nothing in it (`null`). Asked again like any failed read, and a TypeError, which is what reading it threw until
 * it had a name: only the portal's own frame tells it from the rest (components/WidgetRenderer).
 */
export class EmptyWidgetAnswerError extends TypeError {
  constructor() {
    super('The widget answered without content')
    this.name = 'EmptyWidgetAnswerError'
  }
}

/** Error carrying the HTTP status so retry logic can tell transient from permanent failures. */
export class WidgetFetchError extends Error {
  status?: number
  /** The backend's OWN explanation, when the failure response carried one. */
  detail?: string
  constructor(message: string, status?: number, detail?: string) {
    super(message)
    this.name = 'WidgetFetchError'
    this.status = status
    this.detail = detail
  }
}

/**
 * Best-effort read of a failure response's body for the backend's own message.
 *
 * Previously only `res.status` + `res.statusText` reached the UI — a generic HTTP phrase like
 * "Forbidden" — and the body was dropped on the floor, so whatever snowplow said about WHY was
 * never seen by anyone. The body is read once here (the response is being discarded anyway) and
 * the message hoisted onto the error.
 *
 * Deliberately total: a non-JSON body, an empty body, or a body that cannot be read must never
 * turn a failed fetch into a DIFFERENT failure — we are already on the error path.
 */
/**
 * The error body, read ONCE.
 *
 * It returns the parsed object as well as the display message because a 401's step-up
 * discriminator lives in `details.causes[0].reason` (snowplow#1029) and a Response body cannot be
 * read twice — the previous version parsed the JSON, kept only the message and threw the object
 * away, so classifying a 401 would have needed a second read that is guaranteed to fail.
 */
const readErrorBody = async (res: Response): Promise<{ body: unknown; detail: string | undefined }> => {
  try {
    const text = await res.text()
    if (!text) { return { body: null, detail: undefined } }
    try {
      const parsed = JSON.parse(text) as Record<string, unknown>
      const message = parsed.message ?? parsed.error ?? parsed.reason
      if (typeof message === 'string' && message) { return { body: parsed, detail: message.slice(0, 300) } }
      return { body: parsed, detail: text.slice(0, 300) }
    } catch { /* not JSON — fall through to the raw text */ }
    return { body: null, detail: text.slice(0, 300) }
  } catch {
    return { body: null, detail: undefined }
  }
}

/**
 * A widget read with its extras in the BODY: POST /call/read, every other parameter left on the
 * query. Used only when the extras carry what an action handed the page, which must reach no URL.
 *
 * Refuses an endpoint that is not a `/call` — there is no body-carrying form of anything else, and
 * falling back to the query would put the values in the very URL this exists to keep them out of.
 */
export const readWithBodyExtras = (read: TransportFetch, requestUrl: URL, extrasParam: string, signal?: AbortSignal, headers: Record<string, string> = {}): Promise<Response> => {
  const url = new URL(requestUrl.toString())
  if (!url.pathname.endsWith('/call')) {
    throw new WidgetFetchError(`A widget with action extras must read through /call, not ${url.pathname}`)
  }
  url.pathname = `${url.pathname}/read`
  url.searchParams.delete('extras')
  return read(url.toString(), {
    body: JSON.stringify({ extras: extrasParam ? JSON.parse(extrasParam) as unknown : {} }),
    headers: { 'Content-Type': 'application/json', ...headers },
    method: 'POST',
    signal,
  })
}

/**
 * A `/call` endpoint in ONE spelling per widget: its parameters sorted by name and re-encoded, so the
 * same read is the same string however it was written. The shell's startup read of the navigation Menu
 * (config `api.NAV`) and the sider's ref to that Menu (a path snowplow emitted) name one widget in
 * different parameter orders and with the apiVersion's `/` encoded or not; as raw strings they were two
 * query keys, and the Menu was read twice per load. Only the KEY is normalised: the request itself goes
 * out on the endpoint as given. Anything that is not a `/call` read is returned untouched.
 */
export const canonicalWidgetEndpoint = (endpoint: string): string => {
  const queryStart = endpoint.indexOf('?')
  if (queryStart === -1 || endpoint.slice(0, queryStart) !== SNOWPLOW_CALL_PATH) { return endpoint }
  const pairs = [...new URLSearchParams(endpoint.slice(queryStart + 1))]
  // Array.prototype.sort is stable: repeated parameters keep their relative order.
  pairs.sort(([first], [second]) => first.localeCompare(second, 'en'))
  return `${endpoint.slice(0, queryStart)}?${new URLSearchParams(pairs).toString()}`
}

/**
 * A widget's react-query key. The stable 3-tuple, or with the server page for a classic-pager
 * widget, whose every page is its own entry (see useWidgetQuery). The endpoint is canonical
 * (canonicalWidgetEndpoint), so every path to one widget lands on one entry.
 */
export const widgetQueryKey = (widgetEndpoint: string, extrasParam: string, serverPage?: number): readonly unknown[] => {
  const endpoint = canonicalWidgetEndpoint(widgetEndpoint)
  return serverPage === undefined ? ['widgets', endpoint, extrasParam] : ['widgets', endpoint, extrasParam, serverPage]
}

/** Everything one widget read needs, beyond the page. */
export interface WidgetRead {
  /** SNOWPLOW_API_BASE_URL + the widget endpoint, before page, perPage and extras are set. */
  readonly url: string
  /** The extras envelope (buildExtrasParam): on the query, or in the body when `extrasInBody`. */
  readonly extrasParam: string
  /** The page's action extras ride in the body (POST /call/read) and never reach a URL. */
  readonly extrasInBody: boolean
  readonly transport: Pick<WidgetTransport, 'fetch' | 'onUnauthorized'>
  /** The widgetId this read records its live-refresh headers under; undefined when not armed. */
  readonly refreshWidgetId?: string
  /**
   * What a service outside the cluster answered before will do, as far back as what the part shows (olderResponseSeconds). Rights and
   * cluster data are always read anew. ONLY for a snowplow that lists `call.olderResponse`: an older one makes the browser refuse the
   * whole read.
   */
  readonly olderWillDo?: boolean
}

/**
 * HOW LONG ONE WIDGET READ MAY TAKE before the client gives up on it: 30 s.
 *
 * WHY A DEADLINE. A read that never settles (a connection that stalls, a proxy that holds it open)
 * left the widget on its loading skeleton for good: the fetch had no deadline, so neither an error
 * nor the calm timeout state (WidgetStates' WidgetTimeout, with Retry) was ever reached.
 *
 * WHY 30 s, AND WHAT IT IS NOT. This is NOT a snowplow bound; it is the point at which a read is
 * "almost certainly hung". snowplow's 10 s budget bounds only the NETWORK part of a read
 * (pagebudget.PageMaxGoal, snowplow internal/pagebudget/pagebudget.go:35). In-process work (jq, a
 * single-flight wait behind another request's fill, a cold informer sync) is not cut by it, and the
 * only hard server cap is the server WriteTimeout of 300 s. Warm first loads measure p95 0.7 s, max
 * 3.9 s. So 30 s sits well above the 10 s network budget plus warm work, and no read that is
 * merely slow lands on it. The demo-cluster gateway route sets no timeout of its own, so nothing upstream
 * ends a hang sooner. snowplow is adding a server-side deadline; when it lands this client value
 * stays a backstop above it and must be revisited, never made shorter than it.
 */
export const WIDGET_READ_DEADLINE_MS = 30_000

/**
 * The read did not settle within WIDGET_READ_DEADLINE_MS. Carries NO status: none was received, and
 * inventing a 504 would claim the server said something it did not. isTimeoutError recognises it by
 * its message ("timed out"), so WidgetRenderer shows the calm timeout state. It is NOT retried
 * automatically (shouldRetryWidgetFetch): at 30 s a hung read retried 3 times would hold the
 * skeleton about two minutes. The state's Retry button is how a person tries again.
 */
export class WidgetReadTimeoutError extends WidgetFetchError {
  constructor(deadlineMs: number) {
    super(`Widget read timed out after ${deadlineMs / 1000} s`)
    this.name = 'WidgetReadTimeoutError'
  }
}

/**
 * Run `read` under the deadline and the caller's own signal (react-query's: unmount, refetch).
 *
 * One AbortController serves both, wired by hand rather than with AbortSignal.any /
 * AbortSignal.timeout: those are absent from older browsers, and AbortSignal.timeout uses a timer
 * that fake timers cannot drive. The deadline firing and the caller aborting stay distinguishable:
 * the first rejects with WidgetReadTimeoutError, the second with the caller's own abort reason, so a
 * cancel is never reported as a timeout. The race also settles when the transport ignores the
 * signal, which is the case that hangs.
 */
export const withDeadline = <T>(run: (signal: AbortSignal) => Promise<T>, outer: AbortSignal | undefined, deadlineMs: number): Promise<T> => {
  const controller = new AbortController()
  let cleanup = () => { /* replaced below */ }
  const ended = new Promise<never>((_resolve, reject) => {
    const timer = setTimeout(() => {
      // The abort carries the timeout error as its REASON, so the fetch rejects with it rather than
      // with a bare AbortError: the span contract (otel/spanContract.ts wasAborted) drops a read the
      // page withdrew, and a deadline is an outcome that must be exported as a failure.
      const timeout = new WidgetReadTimeoutError(deadlineMs)
      reject(timeout)
      controller.abort(timeout)
    }, deadlineMs)
    const onOuterAbort = () => {
      const reason: unknown = outer?.reason
      reject(reason instanceof Error ? reason : new DOMException('The read was cancelled', 'AbortError'))
      controller.abort(reason)
    }
    if (outer?.aborted) {
      onOuterAbort()
    } else {
      outer?.addEventListener('abort', onOuterAbort, { once: true })
    }
    cleanup = () => {
      clearTimeout(timer)
      outer?.removeEventListener('abort', onOuterAbort)
    }
  })
  return Promise.race([run(controller.signal), ended]).finally(cleanup)
}

/** The address one read goes to, its page and the extras of the query set. */
const requestUrlOf = (read: WidgetRead, { page, perPage }: { page?: number; perPage?: number }): URL => {
  const requestUrl = new URL(read.url)
  if (typeof page === 'number') {
    requestUrl.searchParams.set('page', page.toString())
  }
  if (typeof perPage === 'number') {
    requestUrl.searchParams.set('perPage', perPage.toString())
  }
  if (read.extrasParam && !read.extrasInBody) {
    requestUrl.searchParams.set('extras', read.extrasParam)
  }

  return requestUrl
}

/** How the digest of an answer ends that says of itself that it may be out of date (snowplow refresh_digest.go, `readAsOldSuffix`). */
const MAY_BE_OLD_SUFFIX = '.old'

/**
 * Whether an answer says of itself that it may be out of date: THE one place the ending is read. It counts only beside the key a live
 * refresh comes under. The digest itself is echoed as it came, ending included (./refreshRecords).
 */
export const saysMayBeOld = (headers: Headers): boolean =>
  !!headers.get(REFRESH_HEADER_KEY) && (headers.get(REFRESH_HEADER_DIGEST)?.endsWith(MAY_BE_OLD_SUFFIX) ?? false)

const readWidgetPage = async (read: WidgetRead, params: { page?: number; perPage?: number }, signal: AbortSignal): Promise<Widget> => {
  const requestUrl = requestUrlOf(read, params)

  // The span this request becomes (`krateo.widget.fetch`) names the widget it reads — its resource,
  // namespace and name, never the caller (otel/widgetIdentity.ts). A no-op when telemetry is off.
  // The deadline's combined `signal` rides on the SAME fetch call, so a deadline abort rejects the
  // fetch and the instrumentation ends the span as it ends any failed fetch.
  let res: Response
  const olderSeconds = read.olderWillDo && read.refreshWidgetId ? olderResponseSeconds(read.refreshWidgetId) : undefined
  const headers = olderSeconds === undefined ? undefined : { 'Cache-Control': `max-stale=${olderSeconds}` }
  const askedAt = Date.now()
  try {
    res = await withWidgetIdentity(widgetIdentityOfUrl(requestUrl), () => (read.extrasInBody
      ? readWithBodyExtras(read.transport.fetch, requestUrl, read.extrasParam, signal, headers)
      : read.transport.fetch(requestUrl.toString(), { ...(headers ? { headers } : {}), signal })))
  } catch (error) {
    // No answer, which says nothing about the part: it is read again. A read the page withdrew is not even that.
    if (read.refreshWidgetId && (!signal.aborted || signal.reason instanceof WidgetReadTimeoutError)) { markReadUnanswered(read.refreshWidgetId) }
    throw error
  }

  if (!res.ok) {
    if (read.refreshWidgetId) { noteAccepts(res.headers) }
    // For the live list (refreshRecords.ts). A 401 is about the session, not the part: the sign-in that follows reads again.
    if (read.refreshWidgetId && (res.status === 403 || res.status === 404)) {
      recordRefusedRead(read.refreshWidgetId, requestUrl.searchParams, read.extrasInBody ? read.extrasParam : undefined)
    } else if (read.refreshWidgetId && (res.status === 429 || res.status >= 500)) {
      markReadUnanswered(read.refreshWidgetId)
    } else if (read.refreshWidgetId && res.status !== 401) {
      markPartUnserved(read.refreshWidgetId)
    }
    // ONE read of the body, shared by the 401 classification and the thrown detail.
    const { body, detail } = await readErrorBody(res)
    if (res.status === 401) {
      // The transport decides what a 401 means. Signed in: an expired/invalid token, so the
      // IN-PLACE session-resume modal (components/SessionResume), with the cause snowplow named
      // in the body (snowplow#1029) — concurrent 401s coalesce into one resume, and a successful
      // re-auth invalidates every query so this widget refetches with the fresh token.
      // Anonymous: public serving is off on this install, which the public page reports once for
      // the whole page — never a sign-in prompt, and never a redirect.
      read.transport.onUnauthorized(body)
    }
    throw new WidgetFetchError(`Widget fetch failed: ${res.status} ${res.statusText}`, res.status, detail)
  }

  // The server's clock, as this response says it (`Date`): what the page's time words compare instants with
  // (utils/clock). Every widget read is a sample; the clock keeps the largest of the recent ones.
  noteServerDate(res.headers.get('Date'))

  // Capture the live-refresh coordination headers from THIS response (so coords + key always match
  // the request that produced them). No-op / cleared when the headers are absent (cache-off,
  // RBAC-skipped, or a snowplow without the class header). `requestUrl.searchParams` already carries
  // the page/perPage/extras used.
  if (read.refreshWidgetId) {
    recordRefreshHeaders(read.refreshWidgetId, requestUrl.searchParams, res.headers, read.extrasInBody ? read.extrasParam : undefined, askedAt)
  }

  let answer: unknown
  try {
    answer = await res.json()
  } catch (error) {
    // Only headers came, and the digest among them is of a body nobody has: no answer, whatever ended it.
    if (read.refreshWidgetId) { markAnswerDropped(read.refreshWidgetId) }
    throw error
  }
  if (typeof answer !== 'object' || answer === null) { throw new EmptyWidgetAnswerError() }
  // How old the oldest outside response in it is: the page's "updated" counts from then.
  const ageSeconds = Number(res.headers.get('Age'))
  const aged = ageSeconds > 0 ? { ageSeconds } : {}
  // Marked, so the page can say it (context/StaleNoteContext).
  if (saysMayBeOld(res.headers)) { return { ...(answer as Widget), ...aged, mayBeOld: true } }
  return ageSeconds > 0 ? { ...(answer as Widget), ...aged } : answer as Widget
}

/**
 * The read, and the second read of one day when the answer asks for it (`widgetData.sessionPick`, utils/sessionPick): the same widget
 * with the UTC day of the session's value in the extra `sessionDay`, never the value. It is here so that every read of a widget, a
 * parent's prefetch too, holds both. A day read that fails, or is too late, leaves `sessionDayPart.widgetData` null: the lines that need
 * it are not drawn, the rest of the widget is.
 *
 * EACH READ HAS A DEADLINE OF ITS OWN: the widget's the whole one, the day's what is left of it, so both together never take longer
 * than one, and a day read that hangs does not cost the widget's answer. Only the caller's cancel (`signal`) ends both.
 */
const readWithSessionDay = async (read: WidgetRead, params: { page?: number; perPage?: number }, signal: AbortSignal | undefined, deadlineMs: number): Promise<Widget> => {
  const startedAt = performance.now()
  let widget: Widget
  try {
    widget = await withDeadline((combined) => readWidgetPage(read, params, combined), signal, deadlineMs)
  } catch (error) {
    // The deadline rejects before the read it aborts has noted anything, or in the middle of an answer's body.
    if (read.refreshWidgetId && error instanceof WidgetReadTimeoutError) { markReadUnanswered(read.refreshWidgetId) }
    if (read.refreshWidgetId) { markDayLikeWidget(read.refreshWidgetId) }
    throw error
  }
  const day = typeof widget.status === 'object' && widget.status !== null ? sessionDayWanted(widget.status.widgetData) : undefined
  if (day === undefined) { return widget }
  const extras = read.extrasParam ? JSON.parse(read.extrasParam) as Record<string, unknown> : {}
  const dayRead: WidgetRead = {
    ...read,
    extrasParam: JSON.stringify({ ...extras, [SESSION_DAY_EXTRA]: day }),
    refreshWidgetId: read.refreshWidgetId === undefined ? undefined : sessionDayWidgetId(read.refreshWidgetId),
  }
  try {
    const left = Math.max(0, Math.round(deadlineMs - (performance.now() - startedAt)))
    const answer = await withDeadline((combined) => readWidgetPage(dayRead, params, combined), signal, left)
    const widgetData = typeof answer.status === 'object' && answer.status !== null ? answer.status.widgetData : null
    // Both answers are on screen: the widget may be out of date when either says so.
    return { ...widget, ...(answer.mayBeOld ? { mayBeOld: true } : {}), sessionDayPart: { day, widgetData } }
  } catch (error) {
    if (signal?.aborted) {
      if (read.refreshWidgetId) { markAnswerDropped(read.refreshWidgetId) }
      throw error
    }
    // Any other status is an answer, which readWidgetPage has noted.
    const status = error instanceof WidgetFetchError ? error.status : undefined
    if (dayRead.refreshWidgetId && (status === undefined || status === 429 || status >= 500)) {
      recordUnansweredDay(dayRead.refreshWidgetId, requestUrlOf(dayRead, params).searchParams, read.extrasInBody ? dayRead.extrasParam : undefined)
    }
    console.error(error)
    return { ...widget, sessionDayPart: { day, widgetData: null } }
  }
}

/**
 * One page of a widget: the fetch every widget query (and every prefetch of one) makes. `signal` is
 * react-query's, so leaving the page still cancels the read; the deadline is added in readWithSessionDay.
 */
export const fetchWidgetPage = (
  read: WidgetRead,
  params: { page?: number; perPage?: number },
  signal?: AbortSignal,
  deadlineMs: number = WIDGET_READ_DEADLINE_MS,
): Promise<Widget> => readWithSessionDay(read, params, signal, deadlineMs)
