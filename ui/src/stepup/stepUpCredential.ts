/**
 * The step-up credential: a short-lived JWT from authn's `/oidc/stepup`, held IN MEMORY ONLY.
 *
 * Never localStorage, never sessionStorage: storage is readable by any script on the page, and this token is
 * the one that lets a write through a gate. A reload therefore loses it, by design; the person verifies again.
 *
 * One credential per `acr` (the level the platform's list asked for). It is sent ONLY on a request that
 * matches a gated entry of that acr; every other request keeps the session token.
 *
 * It belongs to the person who verified: `username` is kept with it and compared with the session's whenever
 * it is read, and the whole store is dropped when the session's credential changes (a sign-in, a resume).
 */
export interface StepUpCredential {
  token: string
  acr: string
  username: string
  /** Epoch milliseconds, from the JWT's `exp`. */
  expiresAt: number
}

/** A credential that is within this many ms of its end is treated as ended: the request would arrive too late. */
export const EXPIRY_MARGIN_MS = 10_000

export type CredentialStatus =
  | { state: 'valid'; credential: StepUpCredential }
  | { state: 'expired'; expiredAt: number }
  | { state: 'none' }

const held = new Map<string, StepUpCredential>()
/** When a credential that ran out ended, by acr; kept (without its token) so the prompt can say so. */
const ranOut = new Map<string, number>()

/**
 * The writes the platform has refused for lack of a step-up, by target, with the level it asked for. The list of gated writes does not name
 * them, so this is how the next try of the same write is treated as gated. In memory only, like the credential, and dropped with it.
 */
const refused = new Map<string, { acr: string; capability?: string; username: string }>()

export const rememberRefusedWrite = (target: string, acr: string, capability: string | undefined, username: string): void => {
  refused.set(target, { acr, capability, username })
}

export const refusedWrite = (target: string, username: string | undefined): { acr: string; capability?: string } | undefined => {
  const entry = refused.get(target)

  return entry && entry.username === username ? entry : undefined
}

/**
 * Wired by the sign-in flow (the one module of this feature that may read the session getter), so nothing a
 * public page can render imports the getter through here. A new session credential (sign-in, in-place resume)
 * is a new person or a new session: nothing carries over.
 */
let wired = false
export const dropOnSessionChange = (subscribe: (listener: () => void) => unknown): void => {
  if (wired) { return }
  wired = true
  subscribe(() => {
    held.clear()
    ranOut.clear()
    refused.clear()
  })
}

export const holdCredential = (credential: StepUpCredential): void => {
  held.set(credential.acr, credential)
  ranOut.delete(credential.acr)
}

/** The credential for an acr as of `now`, dropping it (token and all) once it has ended. */
export const credentialStatus = (acr: string, sessionUsername: string | undefined, now: number = Date.now()): CredentialStatus => {
  const credential = held.get(acr)
  if (credential) {
    if (sessionUsername !== undefined && credential.username !== sessionUsername) {
      // Someone else's verification is never used for this session.
      held.delete(acr)
    } else if (credential.expiresAt - EXPIRY_MARGIN_MS > now) {
      return { credential, state: 'valid' }
    } else {
      held.delete(acr)
      ranOut.set(acr, credential.expiresAt)
    }
  }
  const expiredAt = ranOut.get(acr)
  return expiredAt === undefined ? { state: 'none' } : { expiredAt, state: 'expired' }
}

/** Drop the credential the server refused (an expired one that still looked valid to the clock). One held since for the same level stays. */
export const dropCredential = (sent: Pick<StepUpCredential, 'acr' | 'token'>, now: number = Date.now()): void => {
  const credential = held.get(sent.acr)
  if (credential?.token !== sent.token) { return }
  held.delete(sent.acr)
  ranOut.set(sent.acr, Math.min(credential.expiresAt, now))
}

export const clearStepUpCredentials = (): void => {
  held.clear()
  ranOut.clear()
  refused.clear()
}

/** "HH:MM" in the viewer's zone, for the Verified line and the "ran out at" copy. */
export const clockTime = (epochMs: number, locale?: string): string =>
  new Date(epochMs).toLocaleTimeString(locale, { hour: '2-digit', hour12: false, minute: '2-digit' })

const decodeJwtPayload = (token: string): Record<string, unknown> | null => {
  const [, part] = token.split('.')
  if (!part) { return null }
  try {
    const base64 = part.replace(/-/g, '+').replace(/_/g, '/')
    const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4)
    const bytes = Uint8Array.from(atob(padded), (char) => char.charCodeAt(0))
    const parsed: unknown = JSON.parse(new TextDecoder().decode(bytes))
    return typeof parsed === 'object' && parsed !== null ? parsed as Record<string, unknown> : null
  } catch {
    return null
  }
}

/** What the portal reads from a step-up JWT. It does not verify the signature: snowplow does, on use. */
export interface StepUpClaims {
  username: string
  groups: string[]
  /** Epoch ms. */
  expiresAt: number
}

export const stepUpClaimsOf = (token: string): StepUpClaims | null => {
  const payload = decodeJwtPayload(token)
  if (!payload) { return null }
  const { exp, groups, username } = payload
  if (typeof username !== 'string' || username === '' || typeof exp !== 'number') { return null }
  return {
    expiresAt: exp * 1000,
    groups: Array.isArray(groups) ? groups.filter((group): group is string => typeof group === 'string') : [],
    username,
  }
}

/** The group a step-up credential carries (authn StepUpLevel 2). */
export const STEP_UP_GROUP = 'krateo:loa:2'
