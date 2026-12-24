/* eslint-disable sort-keys/sort-keys-fix */
/* Coordinate/object key order mirrors the snowplow protocol doc, not alphabetical. */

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
 * this file: a frame arriving inside the throttle window is DEFERRED rather than
 * dropped (the last change used to be lost); every refetch — event-driven or
 * re-validation — passes through ONE bounded queue, so no trigger can burst the
 * tab; a 401 re-authenticates instead of retrying to the 30 s ceiling forever; and
 * a reconnect re-validates the armed set, because frames published while we were
 * disconnected are gone (snowplow deliberately offers no replay).
 */

import type { Config } from '../context/ConfigContext'
import type { AuthFailureCause } from '../utils/authFailureCause'
import { isSessionEnding, onSessionEnding } from '../utils/sessionEnding'
import type { SessionResumeOutcome } from '../utils/sessionResume'

import { refusalCauseOf } from './refusalCause'
import { drainSseEvents, parseSseBlock } from './sseFrames'

// ────────────────────────────────────────────────────────────────────────────
// Protocol types
// ────────────────────────────────────────────────────────────────────────────

/** The class snowplow keyed a `/call` response under (the `X-Snowplow-Refresh-Class` header). */
export type RefreshClass = 'widgets' | 'widgetContent' | 'restactions'

/** One widget's subscription coordinates — must match its `/call` exactly so the
 * derived key equals the key the event will carry. */
export interface RefreshCoords {
  class: RefreshClass
  group: string
  version: string
  resource: string
  namespace: string
  name: string
  page?: number
  perPage?: number
  extras?: Record<string, unknown>
}

export const REFRESH_HEADER_KEY = 'X-Snowplow-Refresh-Key'
export const REFRESH_HEADER_CLASS = 'X-Snowplow-Refresh-Class'
/**
 * An opaque `v1.<hex>` naming exactly the bytes of THAT `/call` answer, for this identity
 * (snowplow#1324). Stored and echoed back as `held`; never parsed, never computed here.
 */
export const REFRESH_HEADER_DIGEST = 'X-Snowplow-Refresh-Digest'

/**
 * One coordinate as it goes on the wire: the arm coords plus, when the widget's last `/call`
 * carried a digest, `held` — what this tab is currently showing for that key.
 *
 * WHY. `/refreshes` keeps no replay, and this tab re-opens its one stream on every widget mount
 * and unmount (scheduleReconnect) as well as on every transport retry. A change published while a
 * key was not armed on any open stream — inside one of those re-opens, or between a widget's
 * `/call` and its arm — reached nobody. A periodic identical republish used to hide that; with
 * snowplow#1321 a frame goes out only when the bytes change, so a frame lost in such a window
 * stays lost until the next real change. With `held`, snowplow compares what we hold against
 * what our `/call` would answer now and sends one ordinary `refresh` frame for every key we are
 * behind on — which dispatchRefresh handles like any other frame.
 *
 * Kept a separate type, not a field of RefreshCoords: RefreshCoords is what a widget arms with
 * and what decides whether a refetch re-arms (recordRefreshHeaders' equality). The digest changes
 * on every refetch that brought new bytes, so it must never take part in that decision.
 */
export interface SubscribedCoords extends RefreshCoords {
  held?: string
}

/** ≤512 widgets per connection, ≤16 KB decoded `sub` (snowplow returns 400 above either). */
const MAX_WIDGETS = 512
const MAX_SUB_BYTES = 16 * 1024
/** Per-widget refetch throttle: a `refresh` means "data changed, refetch when convenient". */
const REFRESH_THROTTLE_MS = 5000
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

/** UTF-8-safe base64url (extras may carry a Unicode displayName, which `btoa` alone rejects). */
export const base64UrlEncode = (input: string): string => {
  const bytes = new TextEncoder().encode(input)
  let binary = ''
  bytes.forEach((byte) => { binary += String.fromCharCode(byte) })
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '')
}

// SSE frame parsing lives in sseFrames.ts so clients can parse without importing this
// module (which instantiates refreshManager below). Re-exported: callers and tests that
// imported them from here keep working.
export { drainSseEvents, parseSseBlock }

const parseNumber = (raw: string | null): number | undefined => {
  if (raw === null) { return undefined }
  const parsed = parseInt(raw, 10)
  return Number.isNaN(parsed) ? undefined : parsed
}

/**
 * Build a widget's subscription coordinates from the `/call` query params it was
 * fetched with (`apiVersion=<group>/<version>`, `resource`, `name`, `namespace`,
 * `page`, `perPage`, `extras`). Returns null when the params can't form a valid
 * coordinate (so the widget simply isn't armed). `cls` is the verbatim
 * `X-Snowplow-Refresh-Class`.
 */
export const buildRefreshCoords = (params: URLSearchParams, cls: RefreshClass): RefreshCoords | null => {
  const apiVersion = params.get('apiVersion') ?? ''
  const resource = params.get('resource') ?? ''
  const name = params.get('name') ?? ''
  const namespace = params.get('namespace') ?? ''
  if (!apiVersion || !resource || !name) { return null }

  const slash = apiVersion.lastIndexOf('/')
  const group = slash >= 0 ? apiVersion.slice(0, slash) : ''
  const version = slash >= 0 ? apiVersion.slice(slash + 1) : apiVersion

  const coords: RefreshCoords = { class: cls, group, version, resource, namespace, name }

  const page = parseNumber(params.get('page'))
  if (page !== undefined) { coords.page = page }
  const perPage = parseNumber(params.get('perPage'))
  if (perPage !== undefined) { coords.perPage = perPage }

  const extrasRaw = params.get('extras')
  if (extrasRaw) {
    try { coords.extras = JSON.parse(extrasRaw) as Record<string, unknown> } catch { /* leave unset */ }
  }
  return coords
}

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
// Header capture (written by useWidgetQuery's /call fetch, read by the arm hook)
// ────────────────────────────────────────────────────────────────────────────

/** A captured arm-target: the coords to subscribe with + the key events arrive under. */
export interface RefreshEntry {
  coords: RefreshCoords
  key: string
  /**
   * The read carried its extras in the request BODY (never in a URL). Its coordinates then hold
   * those extras, so they may only be sent in the POST subscription body: the `GET ?sub=` fallback
   * would put them in a URL, so a body-only coordinate is left out of that one (see open()).
   */
  bodyOnly?: boolean
}

/**
 * widgetId (the serialized react-query key) → its latest RefreshEntry. Written
 * inside the widget's `/call` queryFn the moment the response resolves (so its
 * coords + key always match THAT response), read by the arm hook on the
 * re-render that the resolved query triggers. The stored object is replaced only
 * when the captured key changes, so the arm hook's `entry.key` effect-dep stays
 * referentially stable between identical fetches and doesn't churn the stream.
 */
const refreshEntries = new Map<string, RefreshEntry>()

/**
 * widgetId → the digest of its most recent `/call` answer, with the key that answer carried.
 *
 * BESIDE refreshEntries, never inside the entry: the entry object's identity is the arm hook's
 * effect dependency (useWidgetLiveRefresh), so replacing it when only the digest moved would
 * re-arm, and every re-arm re-opens the stream — the amplification this file is built to avoid.
 * Overwritten on EVERY response (not only when the entry changes), and deleted whenever a
 * response carries no digest, so `held` always describes the bytes the widget is rendering now.
 * The key is kept so a digest is only ever echoed for the key it was stamped with.
 */
const heldDigests = new Map<string, { digest: string; key: string }>()

/**
 * Record (or clear) a widget's refresh entry from a `/call` response.
 * `headers` is the `Response.headers`; absent class/key (cache-off, RBAC-skipped,
 * identity-less, or a pre-a945763 snowplow) → the entry is cleared (nothing to arm).
 */
export const recordRefreshHeaders = (
  widgetId: string,
  params: URLSearchParams,
  headers: Headers,
  /** The extras envelope the read sent in its body (`extrasInBody`); undefined for a read that put them in the URL. */
  bodyExtras?: string,
): void => {
  const cls = headers.get(REFRESH_HEADER_CLASS)
  const key = headers.get(REFRESH_HEADER_KEY)
  if (!cls || !key || (cls !== 'widgets' && cls !== 'widgetContent' && cls !== 'restactions')) {
    refreshEntries.delete(widgetId)
    heldDigests.delete(widgetId)
    return
  }
  const withExtras = new URLSearchParams(params)
  if (bodyExtras) { withExtras.set('extras', bodyExtras) }
  const coords = buildRefreshCoords(withExtras, cls)
  if (!coords) {
    refreshEntries.delete(widgetId)
    heldDigests.delete(widgetId)
    return
  }
  // Before the equality short-circuit below: the digest moves on refetches that leave the
  // entry untouched, and those are exactly the ones `held` has to stay current across.
  const digest = headers.get(REFRESH_HEADER_DIGEST)
  if (digest) {
    heldDigests.set(widgetId, { digest, key })
  } else {
    heldDigests.delete(widgetId)
  }
  const prev = refreshEntries.get(widgetId)
  // Keep the same object reference when nothing changed, so the arm hook's
  // `entry.key` dependency doesn't re-fire on an identical refetch.
  const bodyOnly = bodyExtras ? true : undefined
  if (prev && prev.key === key && prev.bodyOnly === bodyOnly && JSON.stringify(prev.coords) === JSON.stringify(coords)) { return }
  refreshEntries.set(widgetId, bodyOnly ? { bodyOnly, coords, key } : { coords, key })
}

export const getRefreshEntry = (widgetId: string): RefreshEntry | undefined => refreshEntries.get(widgetId)

/** The digest `widgetId` holds for `key`, or undefined when its last answer carried none for that key. */
export const getHeldDigest = (widgetId: string, key: string): string | undefined => {
  const held = heldDigests.get(widgetId)
  return held && held.key === key ? held.digest : undefined
}

/** Test-only: drop all captured entries. */
export const __resetRefreshEntries = (): void => {
  refreshEntries.clear()
  heldDigests.clear()
}

// ────────────────────────────────────────────────────────────────────────────
// RefreshManager — one multiplexed /refreshes stream per tab
// ────────────────────────────────────────────────────────────────────────────

/** What a widget hands over: react-query's `refetch`. The manager asks it NOT to cancel a read that is already running. */
type Refetch = (options?: { cancelRefetch?: boolean }) => unknown

/**
 * Holds the set of armed widgets, opens ONE fetch-SSE `/refreshes` stream for the
 * whole tab (rebuilt, debounced, when the armed set changes), and on each
 * `refresh` event refetches the matching widget(s) — throttled per widget.
 *
 * Exported (not just the singleton) so tests can drive a fresh instance with an
 * injected clock and feed refresh keys directly via `dispatchRefresh`.
 */
/**
 * What the manager authenticates its stream with: the signed-in session's, handed in by the widget
 * that arms (hooks/useWidgetLiveRefresh.ts, from `useWidgetTransport().session`). This module
 * imports no credential, and the manager holds one only while a signed-in widget is armed: on a
 * public page, whose transport has no session, nothing arms, so nothing can connect.
 */
export interface RefreshCredential {
  /** The bearer. Throws when no session is stored. */
  readonly getAccessToken: () => string
  /** The in-place session resume, raised on a 401. */
  readonly resume: (cause?: AuthFailureCause) => Promise<SessionResumeOutcome>
}

export class RefreshManager {
  /** widgetId → what it armed with: its coords and the key its frames arrive under. */
  private readonly armed = new Map<string, { bodyOnly: boolean; coords: RefreshCoords; key: string }>()
  private readonly keyToWidgets = new Map<string, Set<string>>()
  private readonly refetchById = new Map<string, Refetch>()
  /** Per widget: is a read of its query running right now, whoever started it. Read when a read of ours is about to start. */
  private readonly isFetchingById = new Map<string, () => boolean>()
  /**
   * Per-widget throttle window. `timer` runs for REFRESH_THROTTLE_MS after a leading-edge
   * refetch; `pending` records that at least one frame arrived inside it. Replaces the old
   * `lastRefetch` timestamp, which could only DROP a frame in the window — see scheduleRefetch.
   */
  private readonly throttle = new Map<string, { pending: boolean; timer: ReturnType<typeof setTimeout> | undefined }>()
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
  /** One truncation warning per stream open, not one per armed widget. */
  private warnedTruncation = false
  /**
   * Sticky for the life of the manager: snowplow answered the POST subscription with 404/405,
   * so it predates the body transport and every reconnect goes straight to `GET ?sub=`. Not
   * reset on reconnect — a server rolled mid-session is picked up on the next page load, and
   * re-probing POST on every retry would cost a round trip per attempt against an old server.
   */
  private postUnsupported = false
  /** The coordinates (as built for the stream) whose extras came from a body; see RefreshEntry.bodyOnly. */
  private readonly bodyOnlyCoords = new WeakSet<object>()
  /** The armed widgets' session; dropped when the last one disarms. See RefreshCredential. */
  private credential: RefreshCredential | undefined

  /** Point the manager at the snowplow base URL and the session to open it with (set before each arm). */
  configure(baseUrl: string, credential: RefreshCredential): void {
    this.baseUrl = baseUrl
    this.credential = credential
  }

  /**
   * Arm a widget: subscribe with its `coords`, route events carrying `refreshKey`
   * to `refetch`. Returns a disarm fn (call on unmount). Re-arming the same
   * widgetId replaces its coords/key.
   */
  arm(widgetId: string, coords: RefreshCoords, refreshKey: string, refetch: Refetch, bodyOnly = false, isFetching?: () => boolean): () => void {
    // A report remembered during a running read named the key the widget HAD. Under another key (a filter, a page) the widget
    // reads its new data by itself; the old report must not start a read for it.
    if (this.armed.get(widgetId)?.key !== refreshKey) {
      this.again.delete(widgetId)
      // the window itself stays (a read just started), but a report caught inside it was for the old key too
      const windowState = this.throttle.get(widgetId)
      if (windowState) { windowState.pending = false }
    }
    this.removeFromKeyIndex(widgetId)
    this.armed.set(widgetId, { bodyOnly, coords, key: refreshKey })
    this.refetchById.set(widgetId, refetch)
    this.isFetchingById.delete(widgetId)
    if (isFetching) { this.isFetchingById.set(widgetId, isFetching) }
    let set = this.keyToWidgets.get(refreshKey)
    if (!set) {
      set = new Set()
      this.keyToWidgets.set(refreshKey, set)
    }
    set.add(widgetId)
    this.scheduleReconnect()
    return () => this.disarm(widgetId)
  }

  private disarm(widgetId: string): void {
    this.armed.delete(widgetId)
    this.refetchById.delete(widgetId)
    this.isFetchingById.delete(widgetId)
    this.clearThrottle(widgetId)
    this.eventTriggered.delete(widgetId)
    this.again.delete(widgetId)
    // A queued refetch for an unmounted widget must not run: pump() re-checks refetchById, but
    // dropping it here keeps the queue from growing with dead ids on a page that churns widgets.
    const queued = this.queue.indexOf(widgetId)
    if (queued !== -1) { this.queue.splice(queued, 1) }
    this.removeFromKeyIndex(widgetId)
    // Nothing armed, nothing to authorize: the session is not kept past the widgets that brought it.
    if (this.armed.size === 0) { this.credential = undefined }
    this.scheduleReconnect()
  }

  private clearThrottle(widgetId: string): void {
    const state = this.throttle.get(widgetId)
    if (state?.timer) { clearTimeout(state.timer) }
    this.throttle.delete(widgetId)
  }

  /**
   * Whether `widgetId` is currently armed on the `/refreshes` stream — i.e. it has
   * a live subscription (coords) that the tab's stream is (or will be) carrying.
   * Read-only view over the armed set; the FreshnessBadge's `liveArmed` prop reads
   * this to show the honest "Live" dot only once a push channel is actually open,
   * not merely that the last fetch succeeded.
   */
  isArmed(widgetId: string): boolean {
    return this.armed.has(widgetId)
  }

  private removeFromKeyIndex(widgetId: string): void {
    this.keyToWidgets.forEach((set, key) => {
      if (set.delete(widgetId) && set.size === 0) { this.keyToWidgets.delete(key) }
    })
  }

  /** Look up the widget(s) for an `l1Key` and refetch each, coalesced per widget. */
  dispatchRefresh(l1Key: string): void {
    const widgets = this.keyToWidgets.get(l1Key)
    if (!widgets) { return }
    widgets.forEach((widgetId) => { this.scheduleRefetch(widgetId, true) })
  }

  /**
   * Leading-edge refetch, then one TRAILING catch-up if more frames arrive inside the window.
   *
   * The previous shape compared a timestamp and RETURNED on a frame inside the window — the
   * change that frame announced was simply lost, and since snowplow offers no replay it was lost
   * permanently. That is the wrong trade for a signal that means "the data you are showing is
   * out of date": suppressing the REFETCH is right, suppressing the FACT is not. Same coalescing
   * shape as liveRefresh.ts:92-109 one file over, which had it right all along.
   *
   * `fromFrame` distinguishes an event-driven refetch from a reconnect re-validation; only the
   * former makes a 404 a confirmed delete (see wasRefetchEventTriggered).
   */
  private scheduleRefetch(widgetId: string, fromFrame: boolean): void {
    const state = this.throttle.get(widgetId)
    if (state?.timer) {
      state.pending = true
      return
    }
    this.enqueueRefetch(widgetId, fromFrame)
    const entry: { pending: boolean; timer: ReturnType<typeof setTimeout> | undefined } = { pending: false, timer: undefined }
    entry.timer = setTimeout(() => {
      entry.timer = undefined
      this.throttle.delete(widgetId)
      // Re-enter rather than refetching inline: the trailing catch-up opens its own window, so a
      // continuously-changing object settles at one refetch per window instead of two per window.
      if (entry.pending) { this.scheduleRefetch(widgetId, fromFrame) }
    }, REFRESH_THROTTLE_MS)
    this.throttle.set(widgetId, entry)
  }

  /**
   * THE one place a refetch is started. Both triggers — a `refresh` frame and a reconnect
   * re-validation — go through this queue, so the MAX_INFLIGHT_REFETCH cap wraps them jointly.
   * Two separate caps would not bound the sum, and a stagger beside an unbounded queue only
   * spreads a burst rather than limiting it.
   */
  private enqueueRefetch(widgetId: string, fromFrame: boolean): void {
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

  private scheduleReconnect(): void {
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer) }
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = undefined
      this.connect()
    }, RECONNECT_DEBOUNCE_MS)
  }

  /** Build `?sub=` from the armed coords (capped) and (re)open the single stream. */
  private connect(): void {
    this.controller?.abort()
    this.controller = undefined
    this.clearRetryTimer()
    this.warnedTruncation = false
    // This tab is ending the session (Sign out): the stream was closed by the click and is not opened again.
    if (isSessionEnding()) { return }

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
    void this.stream(coords, token, controller)
  }

  /**
   * The armed coords, each with the digest it holds (see SubscribedCoords), capped to snowplow's
   * limits (warning about what was dropped). Read at connect time, so every (re)open — mount,
   * unmount, retry, re-auth — carries the digests as they are NOW.
   */
  private subCoords(): SubscribedCoords[] {
    let coords = [...this.armed].map(([widgetId, { bodyOnly, coords: armedCoords, key }]): SubscribedCoords => {
      const held = getHeldDigest(widgetId, key)
      const sub = held ? { ...armedCoords, held } : armedCoords
      if (bodyOnly) { this.bodyOnlyCoords.add(sub) }
      return sub
    })
    if (coords.length > MAX_WIDGETS) {
      console.warn(`[live-refresh] ${coords.length} widgets armed > ${MAX_WIDGETS} cap; dropping ${coords.length - MAX_WIDGETS} from the subscription`)
      coords = coords.slice(0, MAX_WIDGETS)
    }
    // ON THE BODY TRANSPORT THIS CAP IS THE REAL ONE. While the subscription went in the query
    // string the EDGE bit first — and lower for a user whose Bearer token carries more group
    // claims — so this 16 KiB cap was unreachable in
    // that deployment and the warning below could never fire. POST removes the URL limit, so the
    // cap below is now the binding constraint and its warning becomes live. The measurement it
    // was added to collect is finally collectable.
    //
    // THE BYTE CAP BITES LONG BEFORE THE COUNT CAP, and it used to bite in silence. A coordinate
    // is ~170-330 B depending on extras, so 16 KiB holds roughly 49-86 of them — far under
    // MAX_WIDGETS=512. A page denser than that lost its TAIL widgets from the subscription with
    // no warning: they render, they look live, and they never refresh. Nobody could tell whether
    // this bound was being hit in the field, so say it out loud, with the count, once per stream
    // open (not once per widget). Raising the constant or shrinking the payload is a separate
    // change — this exists to find out whether either is needed.
    //
    // `held` counts against the cap too (it is part of the body snowplow measures): 45 B per
    // coordinate that carries one (`,"held":"v1.<32 hex>"`), so the cap is applied AFTER it is added.
    const armedCount = coords.length
    while (coords.length > 1 && JSON.stringify(coords).length > MAX_SUB_BYTES) {
      coords.pop()
    }
    if (coords.length < armedCount && !this.warnedTruncation) {
      this.warnedTruncation = true
      console.warn(`[live-refresh] subscription truncated by the ${MAX_SUB_BYTES}-byte cap: ${coords.length} of ${armedCount} armed widgets are subscribed; the remaining ${armedCount - coords.length} will render but never live-refresh`)
    }
    return coords
  }

  /**
   * Open the stream, preferring the POST body and falling back to `GET ?sub=`.
   *
   * WHY THE BODY. `GET /refreshes?sub=` carries the whole subscription base64'd in the query
   * string, so the URL grows ~361 B per widget. Measured on the demo cluster: a 50-widget composition page
   * produced an 18,098-character URL and the INGRESS answered 431 before snowplow saw it — 0
   * stream chunks, 6 immediate closes — while a 17-widget page on the same build returned 200
   * and held the stream open. A body has no length limit of that kind and needs no base64, so
   * the 1.33x encoding inflation goes too (50 coords: 8,401 B of JSON against 11,204 B of base64).
   *
   * WHERE THE CLIFF ACTUALLY IS — measured on the demo cluster, 2026-10-10, and superseding the "~22 widgets"
   * first written here. It is NOT a request-line limit: it is a ~16 KiB budget for the WHOLE
   * HTTP/2 header block, so the query string shares its allowance with every other header. Bare
   * client: through at 16,133 chars, refused at 16,134. Adding 1,627 bytes of headers moved the
   * cliff by exactly 1,627.
   *
   * WHAT SHARES THE BUDGET IS THE BEARER TOKEN, NOT A COOKIE — and this file says so forty lines
   * above, which is why writing "session cookie" here was wrong twice over. `document.cookie` is
   * EMPTY on this portal; snowplow is authenticated with `Authorization: Bearer`, measured at 928
   * bytes. So the cliff moves with the TOKEN, and a token grows with the user's role and group
   * claims — the same page can therefore work for one user and 431 for another whose claims are
   * fatter. There is still no fixed safe widget count to design against.
   *
   * HEADROOM, measured 2026-10-10: the composition detail page subscribed 30 coordinates at
   * 10,656 characters and got a 200 — under the ~15,200 left once the token is accounted for. At
   * ~354 encoded bytes per coordinate that is about thirteen coordinates of margin. (On 2026-10-07
   * the same route carried 50 widgets, produced an 18,098-character URL and WAS refused, so the
   * page's own density moved between those readings; both numbers are real.) The point is that the
   * margin is thin and a page gaining a dozen widgets crosses it silently.
   *
   * The 431 is the edge's: it carries no application headers, and snowplow has no code emitting one.
   *
   * WHY THE FALLBACK, rather than requiring the server first. snowplow accepts the body only from
   * 1.12.41; 1.12.38 and earlier do not. Falling back on 404/405 means this can deploy in either
   * order — against an old server every subscription still works exactly as before, and the body
   * transport starts being used the moment the server supports it, with no client change.
   */
  private async open(coords: SubscribedCoords[], token: string, controller: AbortController): Promise<Response> {
    const headers = { Accept: 'text/event-stream', Authorization: `Bearer ${token}` }

    if (!this.postUnsupported) {
      const posted = await fetch(`${this.baseUrl}/refreshes`, {
        body: JSON.stringify(coords),
        headers: { ...headers, 'Content-Type': 'application/json' },
        method: 'POST',
        signal: controller.signal,
      })
      // 404/405 is "this server has no POST route", not "this subscription is bad". Anything
      // else — including 401 and 5xx — is a real answer and belongs to the caller's handling.
      if (posted.status !== 404 && posted.status !== 405) { return posted }
      this.postUnsupported = true
      console.warn(`[live-refresh] snowplow answered the POST subscription with ${posted.status}; it predates the body transport, falling back to GET ?sub= for this session`)
    }

    // A coordinate whose extras came from a request body stays out of a URL: the GET form has no
    // other place for them. That widget is simply not live on this transport.
    const sub = base64UrlEncode(JSON.stringify(coords.filter((coord) => !this.bodyOnlyCoords.has(coord))))

    return fetch(`${this.baseUrl}/refreshes?sub=${sub}`, { headers, signal: controller.signal })
  }

  private async stream(coords: SubscribedCoords[], token: string, controller: AbortController): Promise<void> {
    let response: Response
    try {
      response = await this.open(coords, token, controller)
    } catch {
      this.scheduleRetry(controller)
      return
    }
    if (response.status === 401) {
      // The end this tab itself began answers its own stream 401: no dialog, no retry.
      if (isSessionEnding()) { return }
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
        if (outcome === 'resumed') { this.scheduleReconnect() }
      }, () => undefined)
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
      //     AT THAT MOMENT: nothing cached for those coordinates yet, or RBAC denied them. Both
      //     can change under the user — a cell gets populated, access is granted — and the same
      //     set would then work.
      // Stopping `scheduleRetry` without latching gives both the right behaviour, so the client
      // needs no way to tell them apart: arm() reaches connect() through scheduleReconnect(),
      // which is a different path from the retry timer, so the next navigation or widget change
      // tries again naturally. A latch would leave a page dead after its cause had cleared.
      //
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
      this.scheduleRetry(controller)
      return
    }
    // Connected cleanly — reset the reconnect backoff.
    this.retryAttempt = 0
    // Frames published while we were disconnected are GONE: the server keeps no replay and the
    // handler sends no ids, so nothing will re-deliver them. Re-validate what we had armed.
    if (this.revalidateOnConnect) {
      this.revalidateOnConnect = false
      this.revalidateArmed()
    }

    const reader = response.body.getReader()
    const decoder = new TextDecoder()
    let buffer = ''
    try {
      for (;;) {
        // eslint-disable-next-line no-await-in-loop -- sequential stream reads are inherent to SSE
        const { done, value } = await reader.read()
        if (done) { break }
        buffer += decoder.decode(value, { stream: true })
        const { events, rest } = drainSseEvents(buffer)
        buffer = rest
        events.forEach((block) => {
          const { data, event } = parseSseBlock(block)
          if (event === 'refresh' && data) { this.dispatchRefresh(data) }
        })
      }
    } catch { /* aborted or transport error — fall through to retry */ }
    // Stream closed (server idle-close / network). Reconnect unless we intentionally aborted.
    this.scheduleRetry(controller)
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
    const ids = [...this.armed.keys()]
    if (ids.length === 0) { return }
    const spread = Math.min(REVALIDATE_SPREAD_MS, ids.length * 300)
    // Jittered per widget, not an evenly-spaced ramp. A ramp de-phases widgets WITHIN a tab but
    // leaves every tab firing on the same grid, so a fleet that reconnected together still
    // arrives in synchronised pulses — the very thing the spread exists to prevent, at finer
    // granularity. Each widget takes an independent offset in [0, spread).
    ids.forEach((widgetId) => {
      this.revalidateTimers.push(setTimeout(() => {
        this.scheduleRefetch(widgetId, false)
      }, Math.round(Math.random() * spread)))
    })
  }

  private clearRevalidateTimers(): void {
    this.revalidateTimers.forEach((timer) => { clearTimeout(timer) })
    this.revalidateTimers = []
  }

  private scheduleRetry(controller: AbortController): void {
    // Only the current, non-aborted stream may schedule a reconnect.
    if (controller.signal.aborted || this.controller !== controller) { return }
    if (this.retryTimer) { return }
    // A retry means the stream genuinely dropped (transport error or server idle-close), so the
    // next connect owes the armed set a re-validation. Set here, NOT in scheduleReconnect.
    this.revalidateOnConnect = true
    const base = Math.min(RECONNECT_BACKOFF_BASE_MS * 2 ** this.retryAttempt, RECONNECT_BACKOFF_MAX_MS)
    // ±25 % so a fleet that dropped together does not retry in lockstep.
    const delay = Math.round(base * (1 - RECONNECT_BACKOFF_JITTER + Math.random() * 2 * RECONNECT_BACKOFF_JITTER))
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
  }

  /** Test-only: tear down timers + the stream and forget all state. */
  reset(): void {
    this.controller?.abort()
    this.controller = undefined
    this.clearReconnectTimer()
    this.clearRetryTimer()
    this.clearRevalidateTimers()
    this.throttle.forEach((state) => {
      if (state.timer) { clearTimeout(state.timer) }
    })
    this.throttle.clear()
    this.armed.clear()
    this.keyToWidgets.clear()
    this.refetchById.clear()
    this.eventTriggered.clear()
    this.queue.length = 0
    this.running.clear()
    this.again.clear()
    this.inFlight = 0
    this.retryAttempt = 0
    this.revalidateOnConnect = false
    this.warnedTruncation = false
    this.credential = undefined
  }
}

/** App-wide singleton: every widget arms against this one stream-per-tab. */
export const refreshManager = new RefreshManager()
onSessionEnding(() => { refreshManager.stopForSessionEnd() })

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
