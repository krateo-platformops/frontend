/**
 * What each part's last `/call` leaves for the live list (hooks/refreshSse.ts): its coordinates, the key of that answer
 * and what it holds. Written by the read (hooks/widgetRequest.ts), read when the stream is opened.
 */

/* eslint-disable sort-keys/sort-keys-fix -- the key order of the coordinates mirrors snowplow's protocol doc */

import { sessionDayWidgetId } from './refreshDay'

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
  /** The `X-Snowplow-Refresh-Key` of the part's last answer: how each part of the live list names its key. */
  key?: string
}

export const REFRESH_HEADER_KEY = 'X-Snowplow-Refresh-Key'
export const REFRESH_HEADER_CLASS = 'X-Snowplow-Refresh-Class'
/**
 * An opaque `v1.<hex>` naming exactly the bytes of THAT `/call` answer, for this identity
 * (snowplow#1324). Stored and echoed back as `held`; never parsed, never computed here.
 */
export const REFRESH_HEADER_DIGEST = 'X-Snowplow-Refresh-Digest'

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

/** Snowplow's word, on `/call` and `/refreshes` answers, that a part of the list may name its `key`. */
export const REFRESH_HEADER_ACCEPTS = 'X-Snowplow-Refreshes-Accepts'

/** The header is a list of words, `key` one of them. */
export const acceptsKey = (headers: Headers | undefined): boolean =>
  !!headers?.get(REFRESH_HEADER_ACCEPTS)?.split(/[\s,]+/).includes('key')

/** A `/call` answer has said it (known before the first stream). */
let callNamesKeys = false
export const callsSayKey = (): boolean => callNamesKeys
/** To be asked for every answer of `/call`, whatever its status. */
export const noteAccepts = (headers: Headers): void => {
  if (acceptsKey(headers)) { callNamesKeys = true }
}

/** The parts whose latest read did not serve them: listed with `"held": "none"` until a good answer. */
const unserved = new Set<string>()

/** The parts whose latest read got no answer (network, 429, 5xx, too late): `key` and `held` stay what they were. */
const unanswered = new Set<string>()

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
  /**
   * The newest answer had no key of snowplow's (not served from the first read on, or served without the header): `key` is the
   * last one it had, or a name of our own. Listed only where snowplow takes `key` (RefreshManager.subCoords).
   */
  quiet?: boolean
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

/** 64 characters 0-9a-f from the part's coordinates (FNV-1a, a name and not a secret): the same at every opening. */
const ownName = (coords: RefreshCoords): string => {
  const text = JSON.stringify(coords)
  return Array.from({ length: 8 }, (_unused, seed) => {
    let hash = 0x811c9dc5 ^ seed
    for (let at = 0; at < text.length; at += 1) { hash = Math.imul(hash ^ text.charCodeAt(at), 0x01000193) }
    return (hash >>> 0).toString(16).padStart(8, '0')
  }).join('')
}

/**
 * The entry of a part that has no key of snowplow's in its newest answer: its coordinates from our own request, under the
 * last key it had, or a name of our own.
 */
const nameOurselves = (widgetId: string, params: URLSearchParams, bodyExtras?: string): void => {
  const withExtras = new URLSearchParams(params)
  if (bodyExtras) { withExtras.set('extras', bodyExtras) }
  const prev = refreshEntries.get(widgetId)
  const coords = buildRefreshCoords(withExtras, prev?.coords.class ?? (params.get('resource') === 'restactions' ? 'restactions' : 'widgets'))
  if (!coords) {
    refreshEntries.delete(widgetId)
    return
  }
  if (prev?.quiet && JSON.stringify(prev.coords) === JSON.stringify(coords)) { return }
  refreshEntries.set(widgetId, { ...(bodyExtras ? { bodyOnly: true } : {}), coords, key: prev?.key ?? ownName(coords), quiet: true })
}

/**
 * Record (or clear) a widget's refresh entry from a `/call` response.
 * `headers` is the `Response.headers`; absent class/key (cache-off, RBAC-skipped,
 * identity-less, or a pre-a945763 snowplow) → a `quiet` entry, which only a snowplow that takes `key` ever hears of.
 */
export const recordRefreshHeaders = (
  widgetId: string,
  params: URLSearchParams,
  headers: Headers,
  /** The extras envelope the read sent in its body (`extrasInBody`); undefined for a read that put them in the URL. */
  bodyExtras?: string,
): void => {
  noteAccepts(headers)
  unserved.delete(widgetId)
  unanswered.delete(widgetId)
  const cls = headers.get(REFRESH_HEADER_CLASS)
  const key = headers.get(REFRESH_HEADER_KEY)
  if (!cls || !key || (cls !== 'widgets' && cls !== 'widgetContent' && cls !== 'restactions')) {
    nameOurselves(widgetId, params, bodyExtras)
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
  if (prev && !prev.quiet && prev.key === key && prev.bodyOnly === bodyOnly && JSON.stringify(prev.coords) === JSON.stringify(coords)) { return }
  refreshEntries.set(widgetId, bodyOnly ? { bodyOnly, coords, key } : { coords, key })
}

export const getRefreshEntry = (widgetId: string): RefreshEntry | undefined => refreshEntries.get(widgetId)

/** `"held": "none"`: the part is listed and what it shows is nothing snowplow served. */
export const HELD_NONE = 'none'

/** An answer after a good one did not serve the part. The entry keeps its identity. */
export const markPartUnserved = (widgetId: string): void => {
  unanswered.delete(widgetId)
  if (refreshEntries.has(widgetId)) { unserved.add(widgetId) }
}

/**
 * A read was answered, and the answer did not serve the part. After a good answer this is `markPartUnserved`. On the part's first read there is no entry:
 * one is made from our own request, under our own name, so that a part served later is noticed.
 */
export const recordRefusedRead = (widgetId: string, params: URLSearchParams, bodyExtras?: string): void => {
  if (!refreshEntries.has(widgetId)) { nameOurselves(widgetId, params, bodyExtras) }
  markPartUnserved(widgetId)
}

/** Whether the part's latest answer did not serve it. */
export const isPartUnserved = (widgetId: string): boolean => unserved.has(widgetId)

/** A read of a part that has an entry got no answer. */
export const markReadUnanswered = (widgetId: string): void => {
  if (refreshEntries.has(widgetId)) { unanswered.add(widgetId) }
}

/**
 * The day read got no answer while the widget itself did. The widget is shown without the part, so nothing else would ask for it
 * again: on the first read too it is made known, under our own name, and read on (ReadOn).
 */
export const recordUnansweredDay = (dayWidgetId: string, params: URLSearchParams, bodyExtras?: string): void => {
  if (!refreshEntries.has(dayWidgetId)) { nameOurselves(dayWidgetId, params, bodyExtras) }
  markReadUnanswered(dayWidgetId)
}

/** The widget's own read failed, so its day part was not read: what is known of the widget goes for that part too. */
export const markDayLikeWidget = (widgetId: string): void => {
  if (unserved.has(widgetId)) {
    markPartUnserved(sessionDayWidgetId(widgetId))
  } else if (unanswered.has(widgetId)) {
    markReadUnanswered(sessionDayWidgetId(widgetId))
  }
}

/**
 * An answer began and is not shown: its body broke off, or the page was left before all of it had come. The digest is of
 * something nobody sees, and the part counts as one whose read got no answer.
 */
export const markAnswerDropped = (widgetId: string): void => {
  heldDigests.delete(widgetId)
  markReadUnanswered(widgetId)
}

/** Whether the part's latest read got no answer. */
export const isReadUnanswered = (widgetId: string): boolean => unanswered.has(widgetId)

/**
 * The digest `widgetId` holds for `key`, or undefined when its last answer carried none for that key. `none` for a part that
 * is not served goes only to a snowplow that takes `key` (`named`): an older one gets the list it always got.
 */
export const getHeldDigest = (widgetId: string, key: string, named = true): string | undefined => {
  if (named && unserved.has(widgetId)) { return HELD_NONE }
  const held = heldDigests.get(widgetId)
  return held && held.key === key ? held.digest : undefined
}

/** Test-only: drop all captured entries. */
export const __resetRefreshEntries = (): void => {
  refreshEntries.clear()
  heldDigests.clear()
  unserved.clear()
  unanswered.clear()
  callNamesKeys = false
}
