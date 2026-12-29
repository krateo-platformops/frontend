/**
 * What the tab remembers across the trip to the sign-in provider, and what it hands the page on the way back.
 *
 * ACROSS THE TRIP (sessionStorage, this tab only): the page to come back to, an identifier of the pending
 * action sufficient to reopen the same dialog, a random `state`, the PKCE verifier, the acr, and a timestamp.
 * Nothing else: no credential, no request body, no token. A test pins the exact key set.
 *
 * ON THE WAY BACK (memory): the page learns that the action should reopen, once, through a tiny store a
 * widget subscribes to (`useResumeStepUp`). It lives in memory because it is consumed within the same page
 * load as the callback that sets it, and a reload should not replay it.
 */
import { useSyncExternalStore } from 'react'

import { isPathOfThisApp } from '../transport/sameOriginPath'

export const STEP_UP_PENDING_KEY = 'KrateoStepUp'

/** The `state` of every step-up authorization request starts with this, so the callback can tell a step-up return from a login one. */
export const STEP_UP_STATE_PREFIX = 'stepup.'

/** A trip that takes longer than this is abandoned: its return no longer matches. */
export const PENDING_TTL_MS = 15 * 60 * 1000

/** A row's values as a Table or List passes them to its action: scalars only. */
export type ActionRow = Record<string, string | number | boolean>

/** Enough to find the same widget and fire the same action for the same row again. */
export interface PendingAction {
  /** `kind:namespace/name` of the widget (see widgetKeyOf). */
  widget: string
  actionId: string
  /**
   * SHA-256 (hex) of the row the action was fired on (see rowDigestOf): a check value, never the row. A Table or List
   * action carries it; the live row is looked up by it on return. Absent for an action that has no row.
   */
  rowDigest?: string
  /** The firing control was `danger`, so the reopened dialog's OK is too. */
  danger?: boolean
}

export interface PendingStepUp {
  state: string
  /** The PKCE verifier of the authorization request, or null when it carried no challenge. */
  verifier: string | null
  /** Path and search to navigate back to. */
  returnTo: string
  /** Null when the origin cannot be reopened (a Form, an agent): the page just comes back. */
  action: PendingAction | null
  acr: string
  /** This trip is the one redo a `StaleAuthentication` earns; a second Stale from it is the administrator's, not another redo. */
  redone?: boolean
  /** This trip is the one more round a `SecondFactorRequired` earns; a second one from it is told the service did not report a second factor, and offers no more rounds by itself. */
  secondRound?: boolean
  /**
   * What to say on the way back when nothing reopens by itself (`action` null): `form` (the action came from a Form, whose values were not kept) or
   * `again` (nothing was sent and the person presses the control again). Absent: nothing is said (a set that was partly written has its own words).
   */
  after?: AfterReturn
  /** Epoch ms. */
  at: number
}

/** What the page says once the person is back and verified, when nothing reopens: see PendingStepUp.after. */
export type AfterReturn = 'again' | 'form'

/** What the way back says for a trip with nothing to reopen: none when something reopens or a set was partly written (it has its own words). */
export const afterOf = (trip: { action: PendingAction | null; applied?: number; fromForm?: boolean }): AfterReturn | undefined => {
  if (trip.action || trip.applied) { return undefined }
  return trip.fromForm ? 'form' : 'again'
}

export const widgetKeyOf = (widget: { kind?: string; metadata?: { name?: string; namespace?: string } } | undefined): string | null =>
  (widget?.metadata?.name ? `${widget.kind ?? ''}:${widget.metadata.namespace ?? ''}/${widget.metadata.name}` : null)

/** The scalar values of a row (the only thing worth carrying; objects and arrays are dropped). */
export const scalarRow = (row: Record<string, unknown> | undefined): ActionRow | undefined => {
  if (!row) { return undefined }
  const out: ActionRow = {}
  for (const [key, value] of Object.entries(row)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') { out[key] = value }
  }
  return out
}

/**
 * A row's check value: SHA-256, hex, of its scalar values as a JSON array of [key, value] pairs sorted by key (an array,
 * so the order does not depend on how an engine orders object keys). Undefined where WebCrypto is unavailable (a page
 * that is not a secure context): the caller then does not offer to reopen.
 */
export const rowDigestOf = async (row: Record<string, unknown>): Promise<string | undefined> => {
  const pairs = Object.entries(scalarRow(row) ?? {}).sort(([left], [right]) => Number(left > right) - Number(left < right))
  try {
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(JSON.stringify(pairs)))
    return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
  } catch {
    return undefined
  }
}

export const savePending = (pending: PendingStepUp): void => {
  sessionStorage.setItem(STEP_UP_PENDING_KEY, JSON.stringify(pending))
}

const isPending = (value: unknown): value is PendingStepUp => {
  if (typeof value !== 'object' || value === null) { return false }
  const record = value as Record<string, unknown>
  return typeof record.state === 'string' && typeof record.returnTo === 'string' && typeof record.acr === 'string'
    && typeof record.at === 'number' && (record.verifier === null || typeof record.verifier === 'string')
}

/** The pending trip, removed as it is read (one trip, one return). Null when there is none or it is unusable or stale. */
export const takePending = (now: number = Date.now()): PendingStepUp | null => {
  let raw: string | null = null
  try {
    raw = sessionStorage.getItem(STEP_UP_PENDING_KEY)
    sessionStorage.removeItem(STEP_UP_PENDING_KEY)
  } catch {
    return null
  }
  if (raw === null) { return null }
  try {
    const parsed: unknown = JSON.parse(raw)
    return isPending(parsed) && now - parsed.at <= PENDING_TTL_MS ? parsed : null
  } catch {
    return null
  }
}

/** Whether THIS tab made a redirect trip with this `state` (peeks; spends nothing). A popup's state is never saved, so it never matches. */
export const isRedirectTripState = (state: string | null): boolean => {
  try {
    const raw = sessionStorage.getItem(STEP_UP_PENDING_KEY)
    return raw !== null && state !== null && (JSON.parse(raw) as { state?: unknown }).state === state
  } catch {
    return false
  }
}

/** A same-site path only: the saved return must never become an open redirect. */
export const safeReturnPath = (path: string): string =>
  (isPathOfThisApp(path) ? path : '/')

// ---- the reopen request, in memory ----

export interface ResumeRequest {
  action: PendingAction
  /** The acr whose credential the reopened action may use even when the list does not name it (a 403 learned it). */
  acr: string
}

let resumeRequest: ResumeRequest | null = null
const listeners = new Set<() => void>()

export const requestResume = (request: ResumeRequest): void => {
  resumeRequest = request
  listeners.forEach((listener) => { listener() })
}

export const pendingResume = (): ResumeRequest | null => resumeRequest

/** Nothing waits to be reopened any more; whoever shows that something does (components/Shell/VerifiedNote.tsx) learns it. */
export const clearResume = (): void => {
  resumeRequest = null
  listeners.forEach((listener) => { listener() })
}

/** Take the request if it names this widget; it is consumed so it reopens once. */
export const takeResumeFor = (widget: string): ResumeRequest | null => {
  if (resumeRequest?.action.widget !== widget) { return null }
  const taken = resumeRequest
  clearResume()
  return taken
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The reopen request, re-rendering on change. */
export const useResumeRequest = (): ResumeRequest | null => useSyncExternalStore(subscribe, pendingResume, pendingResume)
