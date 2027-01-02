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
import { FollowedKeys, FOLLOWS_NONE } from './refreshFollow'
import { bytesOfList, DEFAULT_LIVE_LIMITS, liveLimitsOf, namesBothLimits, type LiveListLimits, type LiveListOutcome } from './refreshLimits'
import { PartList } from './refreshList'
import { ReadOn } from './refreshReadOn'
import { ReadQueue, type Refetch } from './refreshReads'
import { __resetRefreshEntries, forgetUndigested, getHeldDigest, isBackUnread, isFailedInPart, isOwedRead, isOwnName, isPartUnserved, isReadUnanswered, noteLiveRead, notePartLeft, noteToldKey, type RefreshCoords, type SubscribedCoords, toldKeyOf } from './refreshRecords'
import { Retry, Revalidation } from './refreshRetry'
import { type AskToken, TakesKey } from './refreshTakesKey'
import { refusalCauseOf } from './refusalCause'
import { streamRetryAfter } from './sseBackoff'

// ────────────────────────────────────────────────────────────────────────────
// Pace and bounds
// ────────────────────────────────────────────────────────────────────────────

/** Coalesce the burst of arm/disarm calls a page navigation produces into one reconnect. */
const RECONNECT_DEBOUNCE_MS = 200
/** An opening that has had no answer for this long hangs: the next change of the list replaces it. As long as a widget's read may take. */
const OPENING_HANGS_MS = 30_000
/** Snowplow writes a keepalive to every open stream this often (`RefreshLivenessInterval` in its code). */
const KEEPALIVE_MS = 20_000
/** So many in a row that did not come mean a dead stream: this browser slept, or the network path is gone. One alone may just be late. */
const KEEPALIVES_MISSED = 2
/** The longest wait before a list goes out again without its names. */
const NAMES_LOST_MAX_MS = 30_000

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

/** One opening of the stream: what it was sent, and what its own events have said since. */
interface LiveStream {
  /** No stream was open, or only a dead one, before it: see RefreshManager.gap. */
  afterGap: boolean
  controller: AbortController
  /** When something last arrived on it. */
  heard: number
  /** The parts each name on its list stands for. */
  listed: Map<string, Set<string>>
  /** The parts sent with a name: their coordinates, and the key the stream follows them under (`none`: nothing). */
  parts: Map<string, { coords: string; on: string }>
  token: string
}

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
  private baseUrl = ''
  /** The newest opening, connected or still on its way. */
  private controller: AbortController | undefined
  /**
   * The stream that is connected. It goes on until the NEXT one is, so a part on both lists was followed all the time: nothing of it
   * can have been missed, and it is not read for the new opening.
   */
  private open: LiveStream | undefined
  /** No stream was open for a while (it broke off, ended with its token, or went silent): what happened then reached nobody. Cleared by the next one. */
  private gap = false
  /** Not every part found room on the last list, or not with its name: one that goes makes room. */
  private cutShort = false
  /** The opening that has no answer yet, and whether the list has changed since it was sent. */
  private opening: { changed: boolean; controller: AbortController; person: number; since: number; token: string } | undefined
  private reconnectTimer: ReturnType<typeof setTimeout> | undefined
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
   * (`liveNamed`); which parts each name on it stands for is the stream's own (LiveStream.listed).
   */
  private live: string | undefined
  private liveNamed = false
  /** Whether every entry of the open list was sent with a name: the names of a long list may not all fit. */
  private everyNamed = false
  /** How often in a row a list with names met a snowplow that does not take them: the next try waits longer each time. */
  private namesLost = 0
  private readonly list = new PartList()
  private readonly reads = new ReadQueue((widgetId) => {
    this.followed.compare(widgetId)
    this.followed.compare(sessionDayWidgetId(widgetId))
  })
  private readonly retry = new Retry(() => { this.connect() })
  private readonly revalidation = new Revalidation((widgetId) => { this.reads.add(widgetId, false) })
  private readonly followed = new FollowedKeys({
    isReading: (widgetId) => this.isReading(widgetId),
    keyOf: (widgetId) => {
      const part = this.armed.get(widgetId)
      if (!part || isPartUnserved(widgetId) || isReadUnanswered(widgetId)) { return undefined }
      return part.quiet ? '' : part.key
    },
    open: () => { this.connect() },
  })
  private readonly reports = new Reports((widgetId) => { this.reads.add(widgetId, true) })
  private readonly readOn = new ReadOn((widgetId) => { this.reads.add(widgetId, false) })
  /** Counted up when the person signed in changes: a key read for an earlier one is never sent. */
  private person = 0
  /** What the last `/refreshes` answer said a list may hold. */
  private limits: LiveListLimits = DEFAULT_LIVE_LIMITS
  /** Told how each list fared, for the metric. */
  private onList: ((outcome: LiveListOutcome) => void) | undefined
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
    const previous = this.armed.get(widgetId)
    if (previous && JSON.stringify(previous.coords) !== JSON.stringify(coords)) { this.reads.forgetOwed(widgetId) }
    this.removeFromKeyIndex(widgetId)
    this.armed.set(widgetId, { bodyOnly, coords, key: refreshKey, person: this.person, quiet })
    let set = this.keyToWidgets.get(refreshKey)
    if (!set) {
      set = new Set()
      this.keyToWidgets.set(refreshKey, set)
    }
    set.add(widgetId)
    this.reads.arm(widgetId, JSON.stringify(coords), refetch, isFetching)
    if (!quiet || this.takesKey.says() || (!this.controller && !this.reconnectTimer)) { this.scheduleReconnect() }
    this.followed.compare(widgetId)
    return () => this.disarm(widgetId)
  }

  private disarm(widgetId: string): void {
    // The same commit arms it again under a new key: what the stream follows it under goes on.
    queueMicrotask(() => {
      if (this.armed.has(widgetId)) { return }
      this.followed.forget(widgetId)
      this.readOn.forget(widgetId)
      // The open stream may still list it, but its events for it lead to no read: for what it shows when it comes back that is a gap.
      this.open?.parts.delete(widgetId)
      notePartLeft(widgetId)
      // It has really gone. Should it come back before the list is sent, the list goes out again, with what the part holds.
      this.live = undefined
    })
    const was = this.armed.get(widgetId)
    if (was) { this.reads.disarm(widgetId, JSON.stringify(was.coords)) }
    this.armed.delete(widgetId)
    this.removeFromKeyIndex(widgetId)
    // Nothing armed, nothing to authorize: the session is not kept past the widgets that brought it.
    if (this.armed.size === 0) { this.credential = undefined }
    // The stream goes on without it: its events find nobody, and the next list leaves it out. A new one only for what it makes room for.
    if (this.armed.size === 0 || this.cutShort) { this.scheduleReconnect() }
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
    return this.reports.has(widgetId) || this.reads.isReading(widgetId)
  }

  /**
   * Refetch the widget(s) an event names, coalesced per widget. `follows` is the event's second word, which a snowplow that
   * takes `key` adds: the key the stream is on for them from now on, or `none`.
   */
  dispatchRefresh(l1Key: string, follows?: string, stream = this.open): void {
    // The name on the open list first; a key an answer brought later for a part listed without one.
    const widgets = stream?.listed.get(l1Key) ?? this.keyToWidgets.get(l1Key)
    if (!widgets) { return }
    widgets.forEach((widgetId) => {
      const part = stream?.parts.get(widgetId)
      if (part && follows) {
        part.on = follows
        noteToldKey(widgetId, part.coords, follows === FOLLOWS_NONE ? undefined : follows)
      }
      // Once a newer list is on its way, what counts is which key THAT one puts the part on.
      if (!stream || stream.controller === this.controller) { this.followed.told(widgetId, follows) }
      this.noteOwedRead(widgetId, stream?.afterGap)
    })
    new Set([...widgets].map(readOf)).forEach((widgetId) => {
      this.reports.take(widgetId, this.armed.has(sessionDayWidgetId(widgetId)))
    })
  }

  /** The part is about to be read because of the stream: should that be the one read it is owed (isOwedRead), it has it now. */
  private noteOwedRead(widgetId: string, afterGap = false): void {
    if (!this.armed.has(widgetId)) { return }
    // What it shows may be from long ago (it came back, or nobody followed it for a while) or lacks a part: then only a new answer will do.
    if (isOwedRead(widgetId) && !isBackUnread(widgetId) && !isFailedInPart(widgetId) && !afterGap) { this.reads.olderWillDo(readOf(widgetId)) }
    noteLiveRead(widgetId)
  }

  /**
   * Asked by each read of `widgetId` as it starts: whether the stream's opening asked for it, of a part without a digest. Its rights and
   * its cluster data are what may have changed; what a service outside the cluster answered for what is on the page will do.
   */
  takeOlderResponse(widgetId: string): boolean {
    return this.reads.takeOlder(widgetId)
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
    return this.reads.isFromEvent(widgetId)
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
      // One that is on its way is waited for: whatever arrives meanwhile goes into ONE next list, and a page that keeps
      // adding parts faster than an opening is answered still gets its stream.
      if (this.opening && this.isAwaited(this.opening)) {
        this.opening.changed = true
        return
      }
      this.connect()
    }, wait)
  }

  /** Whether the opening on its way is still worth waiting for: of this session, with parts to follow, and not hanging. */
  private isAwaited({ person, since, token }: { person: number; since: number; token: string }): boolean {
    return this.armed.size > 0 && person === this.person && token === this.token() && Date.now() - since < OPENING_HANGS_MS
  }

  /** The session's token; '' without one. */
  private token(): string {
    try {
      return this.credential?.getAccessToken() ?? ''
    } catch {
      return ''
    }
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

  /** End the open stream without another one taking its place. */
  private closeOpen(): void {
    this.open?.controller.abort()
    if (this.controller === this.open?.controller) { this.controller = undefined }
    this.open = undefined
  }

  /**
   * Build the list from the armed coords (capped) and open the stream with it. An opening still on its way gives way to this one
   * (scheduleReconnect waits for it where it can); the stream that IS open stays until this one is connected (see `open`).
   */
  private connect(): void {
    if (this.controller !== this.open?.controller) { this.controller?.abort() }
    this.controller = this.open?.controller
    this.opening = undefined
    this.retry.clear()
    // This tab is ending the session (Sign out): the stream was closed by the click and is not opened again.
    if (isSessionEnding()) {
      this.closeOpen()
      return
    }
    if (this.retry.putOff()) { return }

    if (this.baseUrl && this.credential) {
      this.takesKey.lookForToken(this.askToken, this.baseUrl, this.credential.getAccessToken, () => {
        if (this.armed.size > 0) { this.reopen() }
      })
    }
    const coords = this.subCoords()
    if (coords.length === 0 || !this.baseUrl) {
      this.closeOpen()
      return
    }

    // No session → nothing to authorize; don't open a stream that would 401-loop.
    const token = this.token()
    if (!token) {
      this.closeOpen()
      return
    }
    // A stream belongs to its token: another one's ends first.
    if (this.open && this.open.token !== token) {
      this.closeOpen()
      this.gap = true
    }

    const controller = new AbortController()
    this.controller = controller
    this.liveNamed = this.takesKey.says()
    this.live = this.signature(this.liveNamed)
    this.opening = { changed: false, controller, person: this.person, since: Date.now(), token }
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
    return listable.map(([widgetId, { bodyOnly, coords: armedCoords, key, person, quiet }]): SubscribedCoords => {
      const held = getHeldDigest(widgetId, key, named)
      // `key` and `held` are of the same answer.
      const own = named && person === this.person
      // Without a key of snowplow's the part goes under the one the last event named: then an event comes at the opening only if it is another by now.
      const name = (quiet && !held ? toldKeyOf(widgetId, armedCoords) : undefined) ?? key
      const sub = held || own ? { ...armedCoords, ...(held ? { held } : {}), ...(own ? { key: name } : {}) } : { ...armedCoords }
      return this.list.part(sub, widgetId, bodyOnly)
    })
  }

  /** The opening has its answer. Says whether the list has changed since it was sent. */
  private opened(controller: AbortController): boolean {
    if (this.opening?.controller !== controller) { return false }
    const { changed } = this.opening
    this.opening = undefined
    return changed
  }

  private async stream(all: SubscribedCoords[], token: string, controller: AbortController, shorter?: LiveListLimits): Promise<void> {
    const { cause, list: coords } = this.list.fit(all, shorter ?? this.limits, !shorter && this.namesLimits)
    this.everyNamed = coords.every(({ key }) => key !== undefined)
    this.cutShort = cause !== undefined || (this.liveNamed && !this.everyNamed)
    const stream: LiveStream = { afterGap: false, controller, heard: Date.now(), listed: new Map(), parts: new Map(), token }
    const told = new Set<string>()
    /** The parts sent with a name, as they were sent. */
    const sent = new Map<string, SubscribedCoords>()
    coords.forEach((coord) => {
      const widgetId = this.list.widgetOf(coord)
      if (coord.key === undefined || widgetId === undefined) { return }
      stream.listed.set(coord.key, (stream.listed.get(coord.key) ?? new Set()).add(widgetId))
      const part = this.armed.get(widgetId)
      stream.parts.set(widgetId, { coords: JSON.stringify(part?.coords), on: coord.key })
      if (part?.quiet && coord.held === undefined && toldKeyOf(widgetId, part.coords) === coord.key) { told.add(widgetId) }
      sent.set(widgetId, coord)
    })
    this.followed.sent(new Map([...sent].map(([widgetId, { key }]) => [widgetId, key!])), told)
    let response: Response
    try {
      response = await this.list.transport.open(this.baseUrl, coords, token, controller.signal)
    } catch {
      this.opened(controller)
      // The next try sends the list as it is by then.
      this.scheduleRetry(controller)
      return
    }
    const changed = this.opened(controller)
    if (response.status === 401) {
      // The end this tab itself began answers its own stream 401: no dialog, no retry.
      if (isSessionEnding()) { return }
      // Nothing is subscribed: the next arm or disarm sends the list again, whatever it holds.
      if (this.controller === controller) {
        this.live = undefined
        this.closeOpen()
        this.gap = true
      }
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
    if (changed) { this.scheduleReconnect() }
    const saysKey = answered && this.takesKey.answered(response.headers)
    // A server without the word, reached where one with it was expected. It names the parts by its own keys, which only its own
    // answers tell: every part is read, and keys count again, so the next change re-opens.
    // The list goes out once more without names, also after a 400 or 413: it may have been too long with them only. Where two
    // servers answer in turn, one with the word and one without, each further time waits longer.
    if (answered && this.liveNamed && !saysKey) {
      this.liveNamed = false
      this.followed.clear()
      this.revalidation.start([...new Set([...this.armed.keys()].map(readOf))])
      this.scheduleReconnect(Math.min(NAMES_LOST_MAX_MS, RECONNECT_DEBOUNCE_MS * 2 ** this.namesLost))
      this.namesLost += 1
      if (!response.ok) {
        this.live = undefined
        this.backToOpen(controller)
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
      if (bytesOfList(this.list.cut(all, retry, false).list) < bytesOfList(coords)) {
        console.warn(`[live-refresh] snowplow refused a list of ${coords.length} entries (${response.status}): sending a shorter one once`)
        await this.stream(all, token, controller, retry)
        return
      }
    }
    if (!response.ok && this.controller === controller) { this.live = undefined }
    if (response.status === 413) {
      console.warn(`[live-refresh] snowplow refused the list as too long (413): none of the ${all.length} armed widgets is subscribed. Not retrying this set; the next navigation or widget change will re-subscribe.`)
      this.onList?.({ armed: all.length, cause: 'refused', subscribed: 0 })
      this.backToOpen(controller)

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
      this.backToOpen(controller)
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
    const fuller = shorter ? undefined : this.list.cut(all, named, namesBothLimits(response.headers)).list
    const names = (list: SubscribedCoords[]) => list.filter(({ key }) => key !== undefined).length
    const longer = !!fuller && ((cause !== undefined && fuller.length > coords.length) || (!this.namesLimits && names(fuller) > names(coords)))
    this.limits = named
    this.namesLimits = namesBothLimits(response.headers)
    this.onList?.({ armed: all.length, subscribed: coords.length, ...(cause ? { cause } : {}) })
    // The server takes more than was sent: open again with the longer list. The limits are stored now, so only once.
    if (longer) { this.reopen() }
    // Connected cleanly — reset the reconnect backoff.
    this.retry.connected()
    if (this.liveNamed) { this.namesLost = 0 }
    // Frames published while we were disconnected are GONE: the server keeps no replay and the
    // handler sends no ids, so nothing will re-deliver them. Re-validate what we had armed.
    // Where the parts went with their names, snowplow has compared what each holds and sends an event for those that are behind.
    if (this.revalidateOnConnect) {
      this.revalidateOnConnect = false
      if (!this.liveNamed) { this.revalidation.start([...new Set([...this.armed.keys()].map(readOf))]) }
    }
    const before = this.open
    if (before && Date.now() - before.heard > KEEPALIVES_MISSED * KEEPALIVE_MS) { this.gap = true }
    stream.afterGap = this.gap
    stream.heard = Date.now()
    this.open = stream
    if (before && before.controller !== controller) { before.controller.abort() }
    this.readUncompared(sent, before)
    this.gap = false

    await readRefreshEvents(response.body, (name, follows) => {
      this.dispatchRefresh(name, follows, stream)
    }, () => {
      stream.heard = Date.now()
    })
    // Stream closed (server idle-close / network). Reconnect unless we intentionally aborted.
    this.scheduleRetry(controller)
  }

  /** The opening was refused for good: the stream that is still open is the newest again, so its end is noticed. */
  private backToOpen(controller: AbortController): void {
    if (this.controller === controller && this.open) { this.controller = this.open.controller }
  }

  /** Whether the stream before this one followed the part up to now, for the answer it has. */
  private wasFollowed(widgetId: string, before: LiveStream | undefined): boolean {
    const was = before?.parts.get(widgetId)
    const part = this.armed.get(widgetId)
    return !this.gap && !!was && !!part && was.on !== FOLLOWS_NONE && was.coords === JSON.stringify(part.coords) && (part.quiet || was.on === part.key)
  }

  /**
   * Snowplow has compared what was SENT. A part that was being read meanwhile, or has another answer by now, is read once by
   * ourselves, unless the stream `before` this one followed it all the time. A part whose answer has no digest is read once
   * after it is listed (isOwedRead), and again only after a gap, or at the next opening when a stage of its answer failed. Under a name of our own snowplow always sends one event for
   * it when the stream opens, and that event is its read. So is one read whose last read got no answer: what snowplow
   * compares is the answer before that one, so it may well have nothing to report.
   */
  private readUncompared(sent: Map<string, SubscribedCoords>, before: LiveStream | undefined): void {
    const reads = new Set<string>()
    sent.forEach((coord, widgetId) => {
      const { held } = coord
      const part = this.armed.get(widgetId)
      // One that is read on after failing has a next read of its own already.
      if (!part || this.readOn.has(widgetId) || this.reads.isQueued(readOf(widgetId))) { return }
      const has = getHeldDigest(widgetId, part.key, true)
      if (held === undefined && has === undefined) {
        if (isOwnName(coord) || (!this.gap && !isOwedRead(widgetId))) { return }
        // Back on the page, which reads it itself: that is the read it is owed.
        if (isBackUnread(widgetId) && this.isReading(widgetId)) { return }
        // A stage of it failed, and it is being read: that answer decides. A page that loads opens the stream many times.
        if (!this.gap && isFailedInPart(widgetId) && this.isReading(widgetId)) { return }
        this.noteOwedRead(widgetId, this.gap)
        reads.add(readOf(widgetId))
        return
      }
      if (this.wasFollowed(widgetId, before)) { return }
      if (this.isReading(widgetId) || has !== held) { reads.add(readOf(widgetId)) }
    })
    if (this.liveNamed) {
      this.armed.forEach((_part, widgetId) => {
        const widget = readOf(widgetId)
        if (isReadUnanswered(widgetId) && !this.isReading(widgetId) && !this.readOn.has(widgetId) && !this.readOn.has(widget)) { reads.add(widget) }
      })
    }
    reads.forEach((widgetId) => { this.reads.add(widgetId, false) })
  }

  private scheduleRetry(controller: AbortController, retryAfter?: number): void {
    if (controller.signal.aborted) { return }
    // The open stream has broken off, perhaps while the next one is on its way.
    if (this.open?.controller === controller) {
      this.open = undefined
      this.gap = true
    }
    // With no stream open, the next connect owes the armed set a re-validation: what happens now reaches nobody.
    // Set here, NOT in scheduleReconnect. An opening that failed beside an open stream has cost nothing.
    if (!this.open) { this.revalidateOnConnect = true }
    // Only the newest opening may schedule a reconnect.
    if (this.controller === controller) { this.retry.later(retryAfter) }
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
    this.closeOpen()
    this.controller = undefined
    this.opening = undefined
    this.clearReconnectTimer()
    this.retry.clear()
    this.revalidation.clear()
    this.followed.clear()
    this.readOn.clear()
    this.reports.clear()
  }

  /** The person signed in ends or changes: the keys read so far are theirs and are not sent again. */
  forgetKeys(): void {
    this.person += 1
    this.followed.clear()
    forgetUndigested()
    this.namesLimits = false
  }

  /** Test-only: tear down timers + the stream and forget all state. */
  reset(): void {
    this.controller?.abort()
    this.closeOpen()
    this.controller = undefined
    this.opening = undefined
    this.gap = false
    this.cutShort = false
    this.clearReconnectTimer()
    this.retry.clear()
    this.revalidation.clear()
    this.followed.clear()
    this.readOn.clear()
    this.reports.clear()
    this.armed.clear()
    this.keyToWidgets.clear()
    this.reads.clear()
    this.retry.reset()
    this.revalidateOnConnect = false
    this.limits = DEFAULT_LIVE_LIMITS
    this.namesLimits = false
    this.live = undefined
    this.liveNamed = false
    this.everyNamed = false
    this.namesLost = 0
    this.takesKey.reset()
    this.askToken = undefined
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

/** Whether the read that runs for this widget may be answered with an older response of an outside service: see RefreshManager.takeOlderResponse. */
export const takeOlderResponse = (widgetId: string): boolean => refreshManager.takeOlderResponse(widgetId)

/** Whether this widget's failed reads are repeated by the manager (ReadOn): each is then one request. */
export const isReadRepeated = (widgetId: string): boolean => refreshManager.isReadOn(widgetId)
