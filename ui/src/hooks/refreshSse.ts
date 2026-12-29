/**
 * Per-widget live-refresh over snowplow's `/refreshes` SSE stream.
 *
 * Snowplow's live-refresh-coherence layer (1.5.x, default-ON when the cache is
 * on) pushes a one-line *signal* — never data — when a cluster object behind a
 * widget changes: `event: refresh\ndata: <l1Key>`. The browser matches that key
 * to the widget(s) it rendered and re-issues the widget's normal `GET /call`,
 * which is a warm cache HIT carrying fresh, RBAC-correct content. This replaces
 * polling and the coarse k8s-event firehose (`useLiveWatch`) with a precise,
 * per-widget push.
 *
 * ── Why fetch-SSE + Bearer (not native EventSource) ──────────────────────────
 * The protocol doc's reference impl uses `new EventSource(url, {withCredentials:
 * true})` and a `krateo-session` cookie, because an `EventSource` cannot set the
 * `Authorization` header. The portal authenticates every snowplow call with a
 * Bearer token (`getAccessToken()`, see useWidgetQuery's `/call` fetch), NOT a
 * session cookie — so we take the doc's explicitly-sanctioned alternative
 * ("Non-browser clients … may instead send `Authorization: Bearer <jwt>`") and
 * stream via `fetch` + `ReadableStream`, mirroring the Agentiko transport
 * (components/Agentiko/transport.ts). Trade-off vs EventSource: fetch-SSE has no
 * built-in auto-reconnect, so we reconnect with capped backoff ourselves.
 *
 * ── Forgery-proof arming ─────────────────────────────────────────────────────
 * You DON'T subscribe by key (you can't forge another user's key). You send
 * *coordinates* (GVR + ns + name + page/extras + the class snowplow keyed the
 * response under) and snowplow re-derives the key under YOUR authenticated
 * identity. The class comes verbatim from the `X-Snowplow-Refresh-Class` response
 * header (widgets | widgetContent | restactions) — never guessed. You match
 * incoming events by the `X-Snowplow-Refresh-Key` response header. Both resolve
 * to the same `l1Key`.
 *
 * Gated behind a config feature flag that is **ON by default**
 * (`WIDGET_LIVE_REFRESH_ENABLED !== false`, see isWidgetLiveRefreshEnabled below):
 * an install opts OUT, it does not opt in. A snowplow that predates the
 * `X-Snowplow-Refresh-Class` header (commit a945763) simply never stamps the
 * headers, so nothing arms and the stream idles harmlessly — but on every current
 * install this path IS live, which is why the delivery defects it used to carry
 * were live too. (This comment said "default OFF" until #256; it was stale against
 * the flag's own doc and made the blast radius look smaller than it is.)
 *
 * ── Delivery hardening (#256, snowplow 1.12.6 item 7) ────────────────────────
 * Snowplow now publishes a paced `refresh` frame on DELETE-semantics eviction, so
 * the browser half has to hold up its end. Four things follow, and they are all in
 * this file: a frame arriving while a read of that part runs is REMEMBERED (one more
 * read when it ends) rather than dropped (the last change used to be lost); every refetch — event-driven or
 * re-validation — passes through ONE bounded queue, so no trigger can burst the
 * tab; a 401 re-authenticates instead of retrying to the 30 s ceiling forever; and
 * a reconnect re-validates the armed set, because frames published while we were
 * disconnected are gone (snowplow deliberately offers no replay).
 */

import type { Config } from '../context/ConfigContext'
import { isSessionEnding, onSessionEnding } from '../utils/sessionEnding'
import type { SessionResumeOutcome } from '../utils/sessionResume'
import { onPersonChange } from '../utils/signInSession'

import type { RefreshCredential } from './refreshCredential'
import { readOf, Reports, sessionDayWidgetId } from './refreshDay'
import { readRefreshEvents } from './refreshEvents'
import { FollowedKeys } from './refreshFollow'
import { bytesOfList, cutLiveList, DEFAULT_LIVE_LIMITS, liveLimitsOf, namesBothLimits, type LiveListLimits, type LiveListOutcome } from './refreshLimits'
import { ReadOn } from './refreshReadOn'
import { __resetRefreshEntries, getHeldDigest, isPartUnserved, isReadUnanswered, type RefreshCoords, type SubscribedCoords } from './refreshRecords'
import { type AskToken, TakesKey } from './refreshTakesKey'
import { RefreshTransport } from './refreshTransport'
import { refusalCauseOf } from './refusalCause'
import { delayHonouring, streamRetryAfter } from './sseBackoff'

// ────────────────────────────────────────────────────────────────────────────
// Pace and bounds
// ────────────────────────────────────────────────────────────────────────────

/** Coalesce the burst of arm/disarm calls a page navigation produces into one reconnect. */
const RECONNECT_DEBOUNCE_MS = 200
/** Capped exponential backoff between fetch-SSE reconnect attempts. */
const RECONNECT_BACKOFF_BASE_MS = 1000
const RECONNECT_BACKOFF_MAX_MS = 30000
/**
 * ±25 % jitter on that backoff. Without it a fleet of tabs that lost the stream
 * together — a snowplow rollout, a gateway blip — retries in lockstep forever,
 * turning one outage into a synchronised thundering herd on every subsequent
 * attempt. (Design §10 decision 4.)
 */
const RECONNECT_BACKOFF_JITTER = 0.25
/**
 * Global cap on concurrent widget refetches for the whole tab. The browser gives
 * none worth relying on: the transport is HTTP/2, which removes the old ~6
 * connections-per-host limit, so an eviction burst or a reconnect re-validation on
 * a dense page would otherwise fire as many parallel `/call`s as there are armed
 * widgets. (Design §10 decision 2.)
 */
const MAX_INFLIGHT_REFETCH = 6
/**
 * Ceiling on the window a reconnect's re-validation is spread over: W = min(this, N × 300 ms).
 *
 * The cap above bounds concurrency; this bounds the ARRIVAL RATE, so a fleet reconnecting
 * together does not deliver its whole re-validation in one instant. 30 s, not the 10 s an
 * earlier revision of the design named: at 10 s the constant binds from 34 widgets up, so the
 * self-adapting N × 300 ms term would stop engaging on exactly the dense pages it exists for,
 * and fleet arrival would rise roughly threefold. This value is part of the published contract
 * (snowplow#209, integration doc §9) — change the doc and the code together, or neither.
 */
const REVALIDATE_SPREAD_MS = 30000

// ────────────────────────────────────────────────────────────────────────────
// Pure helpers (exported for unit testing)
// ────────────────────────────────────────────────────────────────────────────

// SSE frame parsing lives in sseFrames.ts so clients can parse without importing this
// module (which instantiates refreshManager below). Re-exported: callers and tests that
// imported them from here keep working.
export { base64UrlEncode, drainSseEvents, parseSseBlock } from './sseFrames'
export { sessionDayWidgetId } from './refreshDay'
export * from './refreshRecords'
export { DEFAULT_LIVE_LIMITS, fitLiveList, liveLimitsOf, REFRESHES_MAX_BYTES_HEADER, REFRESHES_MAX_ENTRIES_HEADER, type LiveListLimits, type LiveListOutcome } from './refreshLimits'

/**
 * Whether per-widget live-refresh is enabled. **ON by default** — every widget rendered via
 * WidgetRenderer (the single universal widget path) arms the tab's `/refreshes` stream.
 * Verified delivering end-to-end on snowplow ≥1.5.13; an older snowplow / cache-off / RBAC-skip
 * degrades to a harmless idle stream (keepalives only, zero events). An install opts OUT by
 * setting `config.api.WIDGET_LIVE_REFRESH_ENABLED: false`. Off until config loads (the arm hook
 * also no-ops without a base URL).
 */
export const isWidgetLiveRefreshEnabled = (config: Config | undefined): boolean => {
  if (!config) { return false }
  return config.api.WIDGET_LIVE_REFRESH_ENABLED !== false
}

// ────────────────────────────────────────────────────────────────────────────
// RefreshManager — one multiplexed /refreshes stream per tab
// ────────────────────────────────────────────────────────────────────────────

/** What a widget hands over: react-query's `refetch`. The manager asks it NOT to cancel a read that is already running. */
type Refetch = (options?: { cancelRefetch?: boolean }) => unknown

/**
 * Holds the set of armed widgets, opens ONE fetch-SSE `/refreshes` stream for the
 * whole tab (rebuilt, debounced, when the armed set changes), and on each
 * `refresh` event refetches the matching widget(s) at once: a report that comes while a
 * read of that part runs leads to exactly one more read when it ends (see `again`).
 *
 * Exported (not just the singleton) so tests can drive a fresh instance with an
 * injected clock and feed refresh keys directly via `dispatchRefresh`.
 */
export class RefreshManager {
  /** widgetId → what it armed with: its coords and the key its frames arrive under. */
  private readonly armed = new Map<string, { bodyOnly: boolean; coords: RefreshCoords; key: string; person: number; quiet: boolean }>()
  private readonly keyToWidgets = new Map<string, Set<string>>()
  private readonly refetchById = new Map<string, Refetch>()
  /** Per widget: is a read of its query running right now, whoever started it. Read when a read of ours is about to start. */
  private readonly isFetchingById = new Map<string, () => boolean>()
  /** FIFO of widgetIds waiting for a refetch slot, and the number currently in flight. */
  private readonly queue: string[] = []
  private inFlight = 0
  /**
   * Widgets with a read of OURS running, each under the token of that read. A report that arrives meanwhile never starts a
   * second read (react-query would cancel the running one and start over: under constant reports a read longer than the
   * window never finished, and the cancelled read held its slot as well). It is remembered in `again`, ONE per widget,
   * whatever number of reports come, and answered by one more read when the running one ends.
   */
  private readonly running = new Map<string, symbol>()
  private readonly again = new Map<string, boolean>()
  /** Widgets whose CURRENT refetch was triggered by a `refresh` frame — see wasRefetchEventTriggered. */
  private readonly eventTriggered = new Set<string>()
  /** Timers for a reconnect's staggered re-validation, so reset()/a newer reconnect can cancel them. */
  private revalidateTimers: ReturnType<typeof setTimeout>[] = []
  private baseUrl = ''
  private controller: AbortController | undefined
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined
  private retryTimer: ReturnType<typeof setTimeout> | undefined
  private retryAttempt = 0
  /** Until when the server asked not to be asked again (a 503 with Retry-After): a re-subscribe waits too. */
  private holdUntil = 0
  /**
   * Set ONLY by scheduleRetry — i.e. by a real transport loss or a server idle-close — and
   * consumed by the next successful connect.
   *
   * NOT set by scheduleReconnect. That path fires on every arm/disarm, and arm/disarm abort and
   * re-open the stream on every widget mount, so re-validating there would burst the armed set on
   * every page navigation: the exact amplification this work exists to remove, triggered by
   * routine use instead of by a fault. The distinction is cause, not "is this the first connect".
   */
  private revalidateOnConnect = false
  /** Whether the last `/refreshes` answer named both limits: only then do the keys count against them like the rest. */
  private namesLimits = false
  /** Whether the list may name each part's `key`. */
  private readonly takesKey = new TakesKey()
  private askToken: AskToken | undefined
  /**
   * WHERE SNOWPLOW TAKES `key` (takesKey), a subscription goes on under the name we sent for as long as the stream is open,
   * whatever key later answers carry. So: what the open list holds (`live`, see signature()), whether it was sent that way
   * (`liveNamed`), and which parts each name on it stands for (`listed`).
   */
  private live: string | undefined
  private liveNamed = false
  /** Whether every entry of the open list was sent with a name: the names of a long list may not all fit. */
  private everyNamed = false
  /** How often in a row a list with names met a snowplow that does not take them: the next try waits longer each time. */
  private namesLost = 0
  private readonly listed = new Map<string, Set<string>>()
  private readonly partOf = new WeakMap<object, string>()
  private readonly followed = new FollowedKeys({
    isReading: (widgetId) => this.isReading(widgetId),
    keyOf: (widgetId) => {
      const part = this.armed.get(widgetId)
      if (!part || isPartUnserved(widgetId) || isReadUnanswered(widgetId)) { return undefined }
      return part.quiet ? '' : part.key
    },
    open: () => { this.connect() },
  })
  private readonly reports = new Reports((widgetId) => { this.enqueueRefetch(widgetId, true) })
  private readonly readOn = new ReadOn((widgetId) => { this.enqueueRefetch(widgetId, false) })
  /** A read owed by a part that is being armed again: kept for the length of the commit that disarms and arms it. */
  private readonly parked = new Map<string, { coords: RefreshCoords; owed: boolean }>()
  /** Counted up when the person signed in changes: a key read for an earlier one is never sent. */
  private person = 0
  /** What the last `/refreshes` answer said a list may hold. */
  private limits: LiveListLimits = DEFAULT_LIVE_LIMITS
  /** Told how each list fared, for the metric. */
  private onList: ((outcome: LiveListOutcome) => void) | undefined
  private readonly transport = new RefreshTransport()
  /** The armed widgets' session; dropped when the last one disarms. See RefreshCredential. */
  private credential: RefreshCredential | undefined

  /** Point the manager at the snowplow base URL and the session to open it with (set before each arm). */
  configure(baseUrl: string, credential: RefreshCredential, askToken?: AskToken, onList?: (outcome: LiveListOutcome) => void): void {
    this.baseUrl = baseUrl
    this.credential = credential
    this.askToken = askToken
    this.onList = onList
  }

  /**
   * Arm a widget: subscribe with its `coords`, route events carrying `refreshKey`
   * to `refetch`. Returns a disarm fn (call on unmount). Re-arming the same
   * widgetId replaces its coords/key.
   *
   * A read remembered during a running one is kept when the same part comes back under a new key only (that key came with
   * the running read's answer, which may be older than the report); it goes when the coordinates change (a filter, a page:
   * the widget reads its new data by itself) and when the part unmounts.
   *
   * `quiet` (RefreshEntry.quiet): where snowplow does not take `key` the part is in no list, so it re-opens no stream.
   */
  arm(widgetId: string, coords: RefreshCoords, refreshKey: string, refetch: Refetch, bodyOnly = false, isFetching?: () => boolean, quiet = false): () => void {
    const same = (other: RefreshCoords): boolean => JSON.stringify(other) === JSON.stringify(coords)
    const previous = this.armed.get(widgetId)
    if (previous && !same(previous.coords)) { this.again.delete(widgetId) }
    const parked = this.parked.get(widgetId)
    this.parked.delete(widgetId)
    this.removeFromKeyIndex(widgetId)
    this.armed.set(widgetId, { bodyOnly, coords, key: refreshKey, person: this.person, quiet })
    this.refetchById.set(widgetId, refetch)
    this.isFetchingById.delete(widgetId)
    if (isFetching) { this.isFetchingById.set(widgetId, isFetching) }
    let set = this.keyToWidgets.get(refreshKey)
    if (!set) {
      set = new Set()
      this.keyToWidgets.set(refreshKey, set)
    }
    set.add(widgetId)
    if (parked && same(parked.coords)) { this.enqueueRefetch(widgetId, parked.owed) }
    if (!quiet || this.takesKey.says() || (!this.controller && !this.reconnectTimer)) { this.scheduleReconnect() }
    this.followed.compare(widgetId)
    return () => this.disarm(widgetId)
  }

  private disarm(widgetId: string): void {
    const was = this.armed.get(widgetId)
    const queued = this.queue.indexOf(widgetId)
    // A read this part is still owed: a re-arm follows at once in the same commit, an unmount is not followed by one.
    const owed = this.again.get(widgetId) ?? (queued === -1 ? undefined : this.eventTriggered.has(widgetId))
    if (was && owed !== undefined) {
      this.parked.set(widgetId, { coords: was.coords, owed })
      queueMicrotask(() => { this.parked.delete(widgetId) })
    }
    // The same commit arms it again under a new key: what the stream follows it under goes on.
    queueMicrotask(() => {
      if (this.armed.has(widgetId)) { return }
      this.followed.forget(widgetId)
      this.readOn.forget(widgetId)
      // It has really gone. Should it come back before the list is sent, the list goes out again, with what the part holds.
      this.live = undefined
    })
    this.armed.delete(widgetId)
    this.refetchById.delete(widgetId)
    this.isFetchingById.delete(widgetId)
    this.eventTriggered.delete(widgetId)
    this.again.delete(widgetId)
    // A queued refetch for an unmounted widget must not run: pump() re-checks refetchById, but
    // dropping it here keeps the queue from growing with dead ids on a page that churns widgets.
    if (queued !== -1) { this.queue.splice(queued, 1) }
    this.removeFromKeyIndex(widgetId)
    // Nothing armed, nothing to authorize: the session is not kept past the widgets that brought it.
    if (this.armed.size === 0) { this.credential = undefined }
    if (!was?.quiet || this.takesKey.says()) { this.scheduleReconnect() }
  }

  /**
   * Whether `widgetId` is currently armed on the `/refreshes` stream — i.e. it has
   * a live subscription (coords) that the tab's stream is (or will be) carrying.
   * Read-only view over the armed set; the FreshnessBadge's `liveArmed` prop reads
   * this to show the honest "Live" dot only once a push channel is actually open,
   * not merely that the last fetch succeeded. Not so for a part snowplow has never served (its name is ours), nor for one
   * the stream follows under nothing.
   */
  isArmed(widgetId: string): boolean {
    const part = this.armed.get(widgetId)
    return !!part && !part.quiet && !this.followed.isLost(widgetId)
  }

  private removeFromKeyIndex(widgetId: string): void {
    this.keyToWidgets.forEach((set, key) => {
      if (set.delete(widgetId) && set.size === 0) { this.keyToWidgets.delete(key) }
    })
  }

  /** Whether a read of the part runs or is still to come: its answer will tell more than the last one does. */
  private isReading(part: string): boolean {
    const widgetId = readOf(part)
    return this.reports.has(widgetId) || this.running.has(widgetId) || this.again.has(widgetId) || this.queue.includes(widgetId) || this.isFetchingById.get(widgetId)?.() === true
  }

  /**
   * Refetch the widget(s) an event names, coalesced per widget. `follows` is the event's second word, which a snowplow that
   * takes `key` adds: the key the stream is on for them from now on, or `none`.
   */
  dispatchRefresh(l1Key: string, follows?: string): void {
    // The name on the open list first; a key an answer brought later for a part listed without one.
    const widgets = this.listed.get(l1Key) ?? this.keyToWidgets.get(l1Key)
    if (!widgets) { return }
    widgets.forEach((widgetId) => { this.followed.told(widgetId, follows) })
    new Set([...widgets].map(readOf)).forEach((widgetId) => {
      this.reports.take(widgetId, this.armed.has(sessionDayWidgetId(widgetId)))
    })
  }

  /**
   * THE one place a refetch is started. Both triggers — a `refresh` frame and a reconnect
   * re-validation — go through this queue, so the MAX_INFLIGHT_REFETCH cap wraps them jointly.
   * Two separate caps would not bound the sum, and a stagger beside an unbounded queue only
   * spreads a burst rather than limiting it. A widget's day part has no read of its own: the widget's brings both.
   */
  private enqueueRefetch(part: string, fromFrame: boolean): void {
    const widgetId = readOf(part)
    if (this.running.has(widgetId)) {
      // A read is running: remember that one more is owed (one, however many reports), keeping whether a report asked for it.
      this.again.set(widgetId, fromFrame || this.again.get(widgetId) === true)
      return
    }
    if (fromFrame) { this.eventTriggered.add(widgetId) }
    if (!this.queue.includes(widgetId)) { this.queue.push(widgetId) }
    this.pump()
  }

  private pump(): void {
    while (this.inFlight < MAX_INFLIGHT_REFETCH && this.queue.length > 0) {
      const widgetId = this.queue.shift()
      if (widgetId === undefined) { return }
      const refetch = this.refetchById.get(widgetId)
      if (!refetch) {
        // Disarmed while queued — drop it and take the next, without burning a slot.
        this.eventTriggered.delete(widgetId)
        continue
      }
      this.inFlight += 1
      const token = Symbol(widgetId)
      this.running.set(widgetId, token)
      // A read of ANOTHER trigger is already running (a filter or page that changed, a write's re-read, a manual refresh): it may have
      // started before the change this report is about. We join it (it is not cancelled) and owe ONE more read when it ends.
      if (this.isFetchingById.get(widgetId)?.() === true) { this.again.set(widgetId, this.eventTriggered.has(widgetId)) }
      // Refetch returns `unknown` (react-query hands back a promise; a test may hand back
      // nothing), so normalize before settling. A rejection is the query's business, not ours —
      // we only need the slot back.
      // `cancelRefetch: false`: should a read of another trigger be running, this one joins it instead of cancelling it.
      void Promise.resolve(refetch({ cancelRefetch: false }))
        .catch(() => undefined)
        .finally(() => {
          // A reset() while it ran has already cleared its books: nothing of this read is left to settle.
          if (this.running.get(widgetId) !== token) { return }
          this.running.delete(widgetId)
          this.inFlight -= 1
          this.eventTriggered.delete(widgetId)
          // The report remembered during the read: one more read, at the END of the queue; dropped if the widget is gone.
          const owed = this.again.get(widgetId)
          this.again.delete(widgetId)
          if (owed !== undefined && this.refetchById.has(widgetId)) { this.enqueueRefetch(widgetId, owed) }
          this.followed.compare(widgetId)
          this.followed.compare(sessionDayWidgetId(widgetId))
          this.pump()
        })
    }
  }

  /**
   * Whether `widgetId`'s in-flight refetch was triggered by a `refresh` frame.
   *
   * Read by the widget query's retry predicate, and deliberately the ONLY thing it needs to know
   * about this manager. A 404 is normally transient — a cold informer right after page load
   * answers 404 for a widget that does exist — so the query retries it. But a frame-triggered
   * refetch is answering an eviction snowplow just published, and there a 404 is a CONFIRMED
   * delete: retrying it three times costs four requests per widget and amplifies a bulk delete
   * fourfold, to reach the same answer.
   */
  isEventTriggered(widgetId: string): boolean {
    return this.eventTriggered.has(widgetId)
  }

  /**
   * A read of the part's query has ended, whoever started it, its retries included: with an answer or without one. See ReadOn.
   * While the widget itself has no answer its day part is not read, and the widget's own series is the only one.
   */
  readEnded(widgetId: string): void {
    const widget = readOf(widgetId)
    const waits = widget !== widgetId && isReadUnanswered(widget)
    if (this.armed.has(widgetId) && isReadUnanswered(widgetId) && !waits && this.takesKey.says()) {
      this.readOn.failed(widgetId)
    } else {
      this.readOn.forget(widgetId)
    }
    // A read of ours compares the keys itself; one that was asked for by hand, or by the page, does it here.
    this.followed.compare(widgetId)
  }

  /** Whether the part's failed reads are repeated by the manager, so not by its query. */
  isReadOn(widgetId: string): boolean {
    return this.readOn.has(widgetId)
  }

  private scheduleReconnect(wait = RECONNECT_DEBOUNCE_MS): void {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer) }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined
      // The open list already holds these parts, every one under a name that goes on: nothing to send again. A part listed
      // without one is known by its key, so a list named in part only is sent again.
      if (this.liveNamed && this.everyNamed && this.controller && this.live === this.signature(true)) { return }
      this.connect()
    }, wait)
  }

  /** Re-open even if the parts are the ones already listed. */
  private reopen(): void {
    this.live = undefined
    this.scheduleReconnect()
  }

  /**
   * What makes a list another list: its parts and their coordinates (the class among them). A part's key counts only where
   * the key is not the name we sent: there a new key is a new subscription, as it always was.
   */
  private signature(named: boolean): string {
    const parts = [...this.armed].map(([widgetId, { coords, key, person, quiet }]) => JSON.stringify([widgetId, coords, quiet || (named && person === this.person) ? null : key]))

    return `${this.person} ${parts.sort().join(' ')}`
  }

  /** Build `?sub=` from the armed coords (capped) and (re)open the single stream. */
  private connect(): void {
    this.controller?.abort()
    this.controller = undefined
    this.clearRetryTimer()
    // This tab is ending the session (Sign out): the stream was closed by the click and is not opened again.
    if (isSessionEnding()) { return }
    const held = this.holdUntil - Date.now()
    if (held > 0) {
      this.retryTimer = setTimeout(() => {
        this.retryTimer = undefined
        this.connect()
      }, held)
      return
    }

    if (this.baseUrl && this.credential) {
      this.takesKey.lookForToken(this.askToken, this.baseUrl, this.credential.getAccessToken, () => {
        if (this.armed.size > 0) { this.reopen() }
      })
    }
    const coords = this.subCoords()
    if (coords.length === 0 || !this.baseUrl) { return }

    // No session → nothing to authorize; don't open a stream that would 401-loop.
    if (!this.credential) { return }
    let token: string
    try {
      token = this.credential.getAccessToken()
    } catch {
      return
    }
    if (!token) { return }

    const controller = new AbortController()
    this.controller = controller
    this.liveNamed = this.takesKey.says()
    this.live = this.signature(this.liveNamed)
    void this.stream(coords, token, controller)
  }

  /**
   * The armed coords, each with the digest it holds (see SubscribedCoords), capped to snowplow's
   * limits (`fit` warns about what was dropped). Read at connect time, so every (re)open — mount,
   * unmount, retry, re-auth — carries the digests as they are NOW.
   */
  private subCoords(): SubscribedCoords[] {
    const named = this.takesKey.says()
    // A part without a key of snowplow's is known by a name we send: there is nothing to list it by where names are not taken.
    const listable = [...this.armed].filter(([, { person, quiet }]) => !quiet || (named && person === this.person))
    return listable.map(([widgetId, { bodyOnly, coords: armedCoords, key, person }]): SubscribedCoords => {
      const held = getHeldDigest(widgetId, key, named)
      // `key` and `held` are of the same answer.
      const own = named && person === this.person
      const sub = held || own ? { ...armedCoords, ...(held ? { held } : {}), ...(own ? { key } : {}) } : { ...armedCoords }
      this.partOf.set(sub, widgetId)
      if (bodyOnly) { this.transport.keepOutOfUrl(sub) }
      return sub
    })
  }

  /**
   * The list cut to snowplow's limits, saying what was left out: a part that is not in the list gets no events. An entry is ~170-450 B, so the default 16 KiB holds about 45 of them, far under 512: the byte limit bites
   * first. `held` is part of what snowplow measures (~45 B an entry), so the cut is made with it in.
   */
  private fit(coords: SubscribedCoords[], limits: LiveListLimits, keysCount: boolean): { list: SubscribedCoords[]; cause?: 'bytes' | 'entries' } {
    const fitted = this.cut(coords, limits, keysCount)
    if (fitted.cause) {
      const limit = fitted.cause === 'bytes' ? `${limits.bytes}-byte` : `${limits.entries}-entry`
      console.warn(`[live-refresh] subscription truncated by the ${limit} cap: ${fitted.list.length} of ${coords.length} armed widgets are subscribed; the remaining ${coords.length - fitted.list.length} get no events`)
    }
    return fitted
  }

  private cut(coords: SubscribedCoords[], limits: LiveListLimits, keysCount: boolean): { list: SubscribedCoords[]; cause?: 'bytes' | 'entries' } {
    return cutLiveList(coords, limits, keysCount, (coord, key) => this.withKey(coord, key))
  }

  /** `coord` with this key or none, still known as one whose extras stay out of a URL. */
  private withKey(coord: SubscribedCoords, key: string | undefined): SubscribedCoords {
    if (coord.key === key) { return coord }
    const { key: had, ...rest } = coord
    void had
    const next: SubscribedCoords = key === undefined ? rest : { ...rest, key }
    this.partOf.set(next, this.partOf.get(coord)!)
    if (this.transport.staysOutOfUrl(coord)) { this.transport.keepOutOfUrl(next) }
    return next
  }

  private async stream(all: SubscribedCoords[], token: string, controller: AbortController, shorter?: LiveListLimits): Promise<void> {
    const { cause, list: coords } = this.fit(all, shorter ?? this.limits, !shorter && this.namesLimits)
    this.everyNamed = coords.every(({ key }) => key !== undefined)
    this.listed.clear()
    /** The parts sent with a name, as they were sent. */
    const sent = new Map<string, SubscribedCoords>()
    coords.forEach((coord) => {
      const widgetId = this.partOf.get(coord)
      if (coord.key === undefined || widgetId === undefined) { return }
      this.listed.set(coord.key, (this.listed.get(coord.key) ?? new Set()).add(widgetId))
      sent.set(widgetId, coord)
    })
    this.followed.sent(new Map([...sent].map(([widgetId, { key }]) => [widgetId, key!])))
    let response: Response
    try {
      response = await this.transport.open(this.baseUrl, coords, token, controller.signal)
    } catch {
      this.scheduleRetry(controller)
      return
    }
    if (response.status === 401) {
      // The end this tab itself began answers its own stream 401: no dialog, no retry.
      if (isSessionEnding()) { return }
      // Nothing is subscribed: the next arm or disarm sends the list again, whatever it holds.
      if (this.controller === controller) { this.live = undefined }
      // An expired token is not a transport fault, and treating it as one is why the gateway saw
      // 553 edge rejections in a single window: every attempt re-presents the SAME dead token,
      // fails, and backs off to the 30 s ceiling — forever, with no path back to a live stream.
      // Raise the in-place session-resume modal instead (the same call useWidgetQuery.ts:243-251
      // makes, and concurrent raises coalesce into one). No scheduleRetry: retrying IS the defect.
      //
      // AND RE-OPEN THE STREAM OURSELVES on success. An earlier version stopped here, assuming
      // re-auth would re-arm the widgets and that the re-arm would reconnect. It does not: the
      // resume flow invalidates the queries and the widgets refetch, but recordRefreshHeaders
      // deliberately returns the SAME entry object when the key has not changed (:214, and
      // useWidgetLiveRefresh's docstring states it), so the arm hook's effect dependencies never
      // change, arm() never re-runs, and connect() is never called again. That turned L13 from
      // "loops forever and never works" into "stops looping and never works" — quieter, equally
      // dead. The reconnect has to be explicit.
      //
      // `logout` needs nothing: the session is gone, so getAccessToken() throws and connect()
      // returns early rather than opening a stream that would only 401 again.
      const { credential } = this
      void (credential ? refusalCauseOf(response).then((cause) => credential.resume(cause)) : Promise.resolve<SessionResumeOutcome>('logout')).then((outcome) => {
        if (outcome === 'resumed') { this.reopen() }
      }, () => undefined)
      return
    }
    // A 413 is a list too long: nothing is subscribed. A 400 to a list longer than the default limits may be the same, from
    // an older snowplow reached after a newer one named a longer limit (a rolling update), or anything else: one shorter try
    // tells, and nothing is stored from it, so another reason does not keep the list short.
    const answered = response.ok || response.status === 413 || response.status === 400
    // Closed meanwhile: another opening has taken its place, and that one's answer is the one that counts.
    if (controller.signal.aborted) { return }
    const saysKey = answered && this.takesKey.answered(response.headers)
    // A server without the word, reached where one with it was expected. It names the parts by its own keys, which only its own
    // answers tell: every part is read, and keys count again, so the next change re-opens.
    // The list goes out once more without names, also after a 400 or 413: it may have been too long with them only. Where two
    // servers answer in turn, one with the word and one without, each further time waits longer.
    if (answered && this.liveNamed && !saysKey) {
      this.liveNamed = false
      this.followed.clear()
      this.revalidateArmed()
      this.scheduleReconnect(Math.min(RECONNECT_BACKOFF_MAX_MS, RECONNECT_DEBOUNCE_MS * 2 ** this.namesLost))
      this.namesLost += 1
      if (!response.ok) {
        this.live = undefined
        this.limits = liveLimitsOf(response.headers)
        this.namesLimits = namesBothLimits(response.headers)
        console.warn(`[live-refresh] this snowplow does not take the names in the list (${response.status}): sending it once more without them`)
        return
      }
    }
    // The other way round: open at once with the names. `held` says what each part has, so nothing is read for it.
    if (response.ok && saysKey && !this.liveNamed) {
      this.revalidateOnConnect = false
      this.connect()
      return
    }
    if (response.status === 413) {
      this.limits = liveLimitsOf(response.headers)
      this.namesLimits = namesBothLimits(response.headers)
    }
    if (!shorter && (response.status === 413 || response.status === 400)) {
      const retry = response.status === 413 ? this.limits : DEFAULT_LIVE_LIMITS
      // Only with a list that is really shorter, by its parts or by their names: the same one would get the same answer.
      if (bytesOfList(this.cut(all, retry, false).list) < bytesOfList(coords)) {
        console.warn(`[live-refresh] snowplow refused a list of ${coords.length} entries (${response.status}): sending a shorter one once`)
        await this.stream(all, token, controller, retry)
        return
      }
    }
    if (!response.ok && this.controller === controller) { this.live = undefined }
    if (response.status === 413) {
      console.warn(`[live-refresh] snowplow refused the list as too long (413): none of the ${all.length} armed widgets is subscribed. Not retrying this set; the next navigation or widget change will re-subscribe.`)
      this.onList?.({ armed: all.length, cause: 'refused', subscribed: 0 })

      return
    }
    if (response.status === 400) {
      // A 400 IS NOT A TRANSPORT FAULT, and retrying one is the defect. The subscription reached
      // snowplow and was rejected on its contents, so the identical body re-sent on a backoff
      // timer gets the identical answer — forever, at the 30 s ceiling, with nothing live and
      // nothing said. That is the same shape as the 401 loop handled above.
      //
      // DELIBERATELY NOT LATCHED FOR THE SESSION. snowplow returns 400 for two different things
      // and only one of them is permanent:
      //   - "subscription body too large" / "empty subscription body" — the same set can never
      //     succeed, so there is nothing to retry.
      //   - "no valid subscription keys" — the set arrived intact but nothing in it was armable
      //     AT THAT MOMENT. That can change under the user, and the same set would then work.
      // Stopping `scheduleRetry` without latching gives both the right behaviour, so the client
      // needs no way to tell them apart: arm() reaches connect() through scheduleReconnect(),
      // which is a different path from the retry timer, so the next navigation or widget change
      // tries again naturally. A latch would leave a page dead after its cause had cleared.
      //
      this.onList?.({ armed: all.length, cause: 'refused', subscribed: 0 })
      // The server's message is read only to SAY which one it was. Nothing branches on it —
      // parsing prose for control flow is how this would rot.
      void response.text().then((detail) => {
        console.warn(`[live-refresh] snowplow rejected the subscription (400): ${detail.trim() || 'no detail'}. Not retrying this set; the next navigation or widget change will re-subscribe.`)
      }, () => {
        console.warn('[live-refresh] snowplow rejected the subscription (400). Not retrying this set; the next navigation or widget change will re-subscribe.')
      })

      return
    }
    if (!response.ok || !response.body) {
      this.scheduleRetry(controller, response.status === 503 ? streamRetryAfter(response.headers?.get('Retry-After')) : undefined)
      return
    }
    const named = liveLimitsOf(response.headers)
    // Not after a second try: a longer list was just refused, and opening it again would go round for ever.
    const fuller = shorter ? undefined : this.cut(all, named, namesBothLimits(response.headers)).list
    const names = (list: SubscribedCoords[]) => list.filter(({ key }) => key !== undefined).length
    const longer = !!fuller && ((cause !== undefined && fuller.length > coords.length) || (!this.namesLimits && names(fuller) > names(coords)))
    this.limits = named
    this.namesLimits = namesBothLimits(response.headers)
    this.onList?.({ armed: all.length, subscribed: coords.length, ...(cause ? { cause } : {}) })
    // The server takes more than was sent: open again with the longer list. The limits are stored now, so only once.
    if (longer) { this.reopen() }
    // Connected cleanly — reset the reconnect backoff.
    this.retryAttempt = 0
    if (this.liveNamed) { this.namesLost = 0 }
    // Frames published while we were disconnected are GONE: the server keeps no replay and the
    // handler sends no ids, so nothing will re-deliver them. Re-validate what we had armed.
    // Where the parts went with their names, snowplow has compared what each holds and sends an event for those that are behind.
    if (this.revalidateOnConnect) {
      this.revalidateOnConnect = false
      if (!this.liveNamed) { this.revalidateArmed() }
    }
    this.readUncompared(sent)

    await readRefreshEvents(response.body, (name, follows) => { this.dispatchRefresh(name, follows) })
    // Stream closed (server idle-close / network). Reconnect unless we intentionally aborted.
    this.scheduleRetry(controller)
  }

  /**
   * Snowplow has compared what was SENT. A part that was being read meanwhile, or has another answer by now, or whose answer
   * had no digest to send, is read once by ourselves. So is one whose last read got no answer: what snowplow compares is
   * the answer before that one, so it may well have nothing to report.
   */
  private readUncompared(sent: Map<string, SubscribedCoords>): void {
    const reads = new Set<string>()
    sent.forEach(({ held }, widgetId) => {
      const part = this.armed.get(widgetId)
      // One that is read on after failing has a next read of its own already.
      if (!part || this.readOn.has(widgetId) || this.queue.includes(readOf(widgetId))) { return }
      if (held === undefined || this.isReading(widgetId) || getHeldDigest(widgetId, part.key, true) !== held) { reads.add(readOf(widgetId)) }
    })
    if (this.liveNamed) {
      this.armed.forEach((_part, widgetId) => {
        const widget = readOf(widgetId)
        if (isReadUnanswered(widgetId) && !this.isReading(widgetId) && !this.readOn.has(widgetId) && !this.readOn.has(widget)) { reads.add(widget) }
      })
    }
    reads.forEach((widgetId) => { this.enqueueRefetch(widgetId, false) })
  }

  /**
   * Re-fetch every armed widget once, spread over W = min(30 s, N × 300 ms).
   *
   * The cap (MAX_INFLIGHT_REFETCH) bounds how many run AT ONCE; this bounds how fast they ARRIVE.
   * Both are needed and they are not substitutes: without the spread a fleet that reconnects
   * together delivers its whole re-validation in one instant, six-at-a-time per tab but all tabs
   * at the same instant. Jitter on the backoff alone is a sub-second window and does not
   * meaningfully de-phase that.
   *
   * These go through the SAME queue as frame-driven refetches, with fromFrame=false: a 404 during
   * re-validation is not evidence of a delete (we may simply have reconnected mid-rollout), so it
   * must stay retryable.
   */
  private revalidateArmed(): void {
    this.clearRevalidateTimers()
    const ids = [...new Set([...this.armed.keys()].map(readOf))]
    if (ids.length === 0) { return }
    const spread = Math.min(REVALIDATE_SPREAD_MS, ids.length * 300)
    // Jittered per widget, not an evenly-spaced ramp. A ramp de-phases widgets WITHIN a tab but
    // leaves every tab firing on the same grid, so a fleet that reconnected together still
    // arrives in synchronised pulses — the very thing the spread exists to prevent, at finer
    // granularity. Each widget takes an independent offset in [0, spread).
    ids.forEach((widgetId) => {
      this.revalidateTimers.push(setTimeout(() => {
        this.enqueueRefetch(widgetId, false)
      }, Math.round(Math.random() * spread)))
    })
  }

  private clearRevalidateTimers(): void {
    this.revalidateTimers.forEach((timer) => { clearTimeout(timer) })
    this.revalidateTimers = []
  }

  private scheduleRetry(controller: AbortController, retryAfter?: number): void {
    // Only the current, non-aborted stream may schedule a reconnect.
    if (controller.signal.aborted || this.controller !== controller) { return }
    if (this.retryTimer) { return }
    // A retry means the stream genuinely dropped (transport error or server idle-close), so the
    // next connect owes the armed set a re-validation. Set here, NOT in scheduleReconnect.
    this.revalidateOnConnect = true
    const base = Math.min(RECONNECT_BACKOFF_BASE_MS * 2 ** this.retryAttempt, RECONNECT_BACKOFF_MAX_MS)
    // ±25 % so a fleet that dropped together does not retry in lockstep.
    const own = Math.round(base * (1 - RECONNECT_BACKOFF_JITTER + Math.random() * 2 * RECONNECT_BACKOFF_JITTER))
    const delay = delayHonouring(own, retryAfter)
    this.holdUntil = retryAfter === undefined ? 0 : Date.now() + delay
    this.retryAttempt += 1
    this.retryTimer = setTimeout(() => {
      this.retryTimer = undefined
      this.connect()
    }, delay)
  }

  private clearRetryTimer(): void {
    if (this.retryTimer) {
      clearTimeout(this.retryTimer)
      this.retryTimer = undefined
    }
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer)
      this.reconnectTimer = undefined
    }
  }

  /** The click on Sign out: close the stream and every timer that would reopen it. `connect` then refuses to open another. */
  stopForSessionEnd(): void {
    this.controller?.abort()
    this.controller = undefined
    this.clearReconnectTimer()
    this.clearRetryTimer()
    this.clearRevalidateTimers()
    this.followed.clear()
    this.readOn.clear()
    this.reports.clear()
  }

  /** The person signed in ends or changes: the keys read so far are theirs and are not sent again. */
  forgetKeys(): void {
    this.person += 1
    this.followed.clear()
    this.namesLimits = false
  }

  /** Test-only: tear down timers + the stream and forget all state. */
  reset(): void {
    this.controller?.abort()
    this.controller = undefined
    this.clearReconnectTimer()
    this.clearRetryTimer()
    this.clearRevalidateTimers()
    this.followed.clear()
    this.readOn.clear()
    this.reports.clear()
    this.armed.clear()
    this.keyToWidgets.clear()
    this.refetchById.clear()
    this.eventTriggered.clear()
    this.queue.length = 0
    this.running.clear()
    this.again.clear()
    this.inFlight = 0
    this.retryAttempt = 0
    this.holdUntil = 0
    this.revalidateOnConnect = false
    this.limits = DEFAULT_LIVE_LIMITS
    this.namesLimits = false
    this.live = undefined
    this.liveNamed = false
    this.everyNamed = false
    this.namesLost = 0
    this.listed.clear()
    this.takesKey.reset()
    this.askToken = undefined
    this.parked.clear()
    this.onList = undefined
    this.credential = undefined
  }
}

/** App-wide singleton: every widget arms against this one stream-per-tab. */
export const refreshManager = new RefreshManager()
onSessionEnding(() => {
  refreshManager.forgetKeys()
  refreshManager.stopForSessionEnd()
})
onPersonChange(() => {
  __resetRefreshEntries()
  refreshManager.forgetKeys()
})

/**
 * Whether the given widget currently has a live `/refreshes` subscription armed on
 * the tab-wide stream. A read-only check over the singleton's armed set — used by
 * WidgetRenderer to drive the FreshnessBadge's `liveArmed` prop so the green "Live"
 * dot only shows when a push channel is genuinely open for THAT widget (replacing
 * the render-local `isSuccess && !isStale` proxy). Off (false) whenever live-refresh
 * is disabled, the response wasn't cache-keyed, or the widget hasn't armed yet.
 */
export const isWidgetArmed = (widgetId: string): boolean => refreshManager.isArmed(widgetId)

/**
 * Whether this widget's in-flight refetch was triggered by a `refresh` frame rather than by a
 * mount, a re-validation or a user action.
 *
 * This is the whole contract between the refresh transport and the widget query's retry policy —
 * deliberately one boolean, so the retry predicate needs to know nothing about the manager's
 * internals and a test can assert the single-request-on-eviction behaviour against it directly.
 * See RefreshManager.isEventTriggered for why a 404 means different things on the two paths.
 */
export const wasRefetchEventTriggered = (widgetId: string): boolean => refreshManager.isEventTriggered(widgetId)

/** Whether this widget's failed reads are repeated by the manager (ReadOn): each is then one request. */
export const isReadRepeated = (widgetId: string): boolean => refreshManager.isReadOn(widgetId)
