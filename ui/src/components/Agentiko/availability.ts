/**
 * Whether this user can actually drive the configured agent right now — CLICKABILITY, as distinct
 * from `enabled`, which is only whether Agentiko is configured at all and governs visibility.
 *
 * Two witnesses, in increasing order of authority:
 *
 * THE PROBE — a GET of the A2A base carrying the Bearer the real turns carry. 401/403 mean this
 * user cannot drive the agent at all (invalid session, or agentgateway RBAC denies them this
 * agent); 502-504 mean the proxy could not reach the agent upstream (not deployed, or down). Both
 * are a dead click. Anything else (200/404/405/…) means it answered. It starts UNANSWERED, and an
 * unanswered probe is not reachable: seeding it `true` made every control live for the whole first
 * round-trip of every page load, which is precisely the first-login window the dead clicks were
 * reported from. Being briefly disabled while we find out is the honest direction to be wrong in.
 *
 * BUT "not yet known" is not "unavailable", and the rail must not say it is. `checking` is true
 * until the probe answers, so the copy can say so instead of naming three failures that have not
 * happened. A probe that never answers is a failure, so PROBE_TIMEOUT_MS ends the wait.
 *
 * THE TURN — `markUnavailable`, called when a real turn comes back 401/403. A gateway that answers
 * a bare GET while denying the actual turn reads as reachable to the probe, and stays that way for
 * every later click. The turn is authoritative because it IS the request rather than a guess about
 * one, and learning from it closes that gap WITHOUT making the probe stricter — which would have
 * disabled installs whose gateway legitimately 404s a bare GET.
 *
 * The probe re-runs when the endpoint changes and on window focus, so an agent deployed or
 * recovered later re-enables the rail without a page reload.
 */
import { useCallback, useEffect, useMemo, useState } from 'react'

import { a2aAuthHeader } from './transport'

interface AvailabilityInput {
  /** Agentiko is configured at all: an endpoint is present, or dev echo is on. */
  enabled: boolean
  endpoint: string | undefined
  /** The installer's AUTOPILOT_AVAILABLE flag: a hard "not deployed / not licensed" off switch. */
  flagAvailable: boolean
  /** Dev/demo echo transport — there is no agent to reach, so it is always reachable. */
  useEcho: boolean
}

/**
 * WHY the agent cannot be used, for the status panel (AgentikoStatusPanel): the first probe has not answered
 * (`connecting`), the agent answered but refused this user's session (`not-permitted`, 401/403, or a real turn
 * refused), or it did not answer (`unreachable`, 502-504, a network failure, or no answer in time).
 */
export type AvailabilityCause = 'connecting' | 'not-permitted' | 'unreachable'

export interface Availability {
  /** Record that a real turn was refused for this user (401/403). Stable across renders. */
  markUnavailable: () => void
  /** What the rail consumes to decide whether its controls are live. */
  reachable: boolean
  /** The first probe has not answered yet, so `reachable: false` says nothing has failed. */
  checking: boolean
  /** What the status panel shows (AgentikoStatusPanel). */
  availability: AvailabilityStatus
}

/** The field the provider's context carries. Absent in a context built without a probe, where the rail falls back to `reachable` and `checking`. */
export interface AvailabilityContext {
  availability?: AvailabilityStatus
}

export interface AvailabilityStatus {
  /** Why it is not usable, or null while it is. */
  cause: AvailabilityCause | null
  /** The HTTP status the last probe answered with, when it answered at all. */
  status: number | undefined
  /** When the last verdict was reached (a probe's answer, or a refused turn). */
  checkedAt: Date | undefined
  /** A "Check again" probe is out. */
  rechecking: boolean
  /** Probe now, without waiting for the window to be focused again. */
  recheck: () => void
}

interface Verdict { ok: boolean; refused: boolean; status: number | undefined; at: Date }

/** How long a silent probe counts as still checking, before it is treated as unreachable. */
export const PROBE_TIMEOUT_MS = 10_000

export const useAgentikoAvailability = ({ enabled, endpoint, flagAvailable, useEcho }: AvailabilityInput): Availability => {
  const [verdict, setVerdict] = useState<Verdict | null>(null)
  const [rechecking, setRechecking] = useState(false)
  // Bumped by `recheck`: the effect below runs again, so the person's "Check again" is a probe now.
  const [nonce, setNonce] = useState(0)
  useEffect(() => {
    if (!enabled || useEcho || !flagAvailable || !endpoint) {
      return
    }
    const ctrl = new AbortController()
    const timer = setTimeout(() => { setVerdict((known) => known ?? { at: new Date(), ok: false, refused: false, status: undefined }) }, PROBE_TIMEOUT_MS)
    const settle = (next: Verdict) => {
      setVerdict(next)
      setRechecking(false)
    }
    const probe = () => {
      fetch(`${endpoint.replace(/\/$/, '')}/`, { headers: a2aAuthHeader(), method: 'GET', signal: ctrl.signal })
        .then((res) => settle({ at: new Date(), ok: res.status !== 401 && res.status !== 403 && (res.status < 502 || res.status > 504), refused: res.status === 401 || res.status === 403, status: res.status }))
        .catch(() => {
          if (!ctrl.signal.aborted) {
            settle({ at: new Date(), ok: false, refused: false, status: undefined })
          }
        })
    }
    probe()
    window.addEventListener('focus', probe)
    return () => {
      clearTimeout(timer)
      ctrl.abort()
      window.removeEventListener('focus', probe)
    }
  }, [enabled, useEcho, flagAvailable, endpoint, nonce])

  const markUnavailable = useCallback(() => setVerdict({ at: new Date(), ok: false, refused: true, status: undefined }), [])
  const recheck = useCallback(() => {
    setRechecking(true)
    setNonce((count) => count + 1)
  }, [])
  const checking = enabled && flagAvailable && !useEcho && Boolean(endpoint) && verdict === null
  const reachable = enabled && flagAvailable && (useEcho || verdict?.ok === true)
  let cause: AvailabilityCause | null = null
  if (!reachable) { cause = verdict?.refused ? 'not-permitted' : 'unreachable' }
  if (checking) { cause = 'connecting' }
  const checkedAt = verdict?.at
  const status = verdict?.status
  const availability = useMemo(() => ({ cause, checkedAt, recheck, rechecking, status }), [cause, checkedAt, recheck, rechecking, status])

  return { availability, checking, markUnavailable, reachable }
}

/**
 * Whether an `?ask=` deep-link (askDeepLink.ts) can start a turn now: `ready` (licensed and
 * reachable), `checking` (licensed, the probe has not answered yet), `unavailable` (licensed, not
 * reachable) or `locked` (no licence).
 *
 * Here rather than in askDeepLink.ts because eight provider tests replace that module wholesale,
 * and the provider calls this.
 */
export type AskAccess = 'checking' | 'locked' | 'ready' | 'unavailable'

export const askAccessOf = ({ checking, licensed, reachable }: { checking: boolean; licensed: boolean; reachable: boolean }): AskAccess => {
  if (!licensed) { return 'locked' }
  if (reachable) { return 'ready' }
  return checking ? 'checking' : 'unavailable'
}
