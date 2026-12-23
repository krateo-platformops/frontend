/**
 * Ending the identity provider's session at sign-out, through authn (authn#284), for an install that switched it on.
 *
 * Only when authn's `/strategies` gave the entry BOTH `signOutAuthCodeURL` and `signOutPath` (utils/idpLogout keeps them from sign-in) and
 * `POST /logout` answered 200 for this tab. Without them the sign-out is exactly what it was: the browser leaves through the provider's own
 * end-session address (or straight to the sign-in page). Nothing here runs then.
 *
 * The trip, after this tab's stores were wiped:
 *   1. the browser goes to `signOutAuthCodeURL` (`prompt=none`) with a state of its own (this file's prefix) and a PKCE challenge;
 *   2. the provider answers at `/auth` with a `code`, or with `error=login_required` (no session there any more: the NORMAL answer on this trip);
 *   3. the page (pages/Auth/ProviderSignOutReturn) sends `POST <authn><signOutPath>?name=<entry>` with the token `POST /logout` just ended
 *      (accepted by authn for exactly this), the code and the verifier, and waits at most seven seconds;
 *   4. `ended` and `none` go to the sign-in page; anything else (`unconfirmed`, any error, no answer, a provider error other than
 *      `login_required`) goes to the provider's own end-session page, the way it always did.
 * A return carrying this state NEVER signs anybody in. The record of the trip, with the ended token, lives only in this tab's session
 * storage, and is removed the moment it is read.
 */
import { codeChallengeOf, newCodeVerifier, newSocialLoginState, socialLoginURL } from '../pages/Login/SocialLogin/SocialLogin'

import type { ProviderSignOut } from './idpLogout'
import { withLimit } from './signInLimit'

export const SIGN_OUT_STATE_PREFIX = 'krateo-so-'
export const PROVIDER_SIGN_OUT_KEY = 'KrateoSO'
/** The longest the page waits for authn's answer (authn itself spends at most five seconds on the provider). */
export const PROVIDER_SIGN_OUT_LIMIT_MS = 7000

export const isSignOutState = (state: string | null): boolean => state !== null && state.startsWith(SIGN_OUT_STATE_PREFIX)

interface Trip {
  /** The provider's own end-session address, to go to when the end could not be confirmed; null when there is none. */
  endSession: string | null
  name: string
  path: string
  state: string
  token: string
  verifier: string
}

export type ProviderEnd = 'ended' | 'none' | 'unconfirmed'

/**
 * Records the trip and returns the address to leave for, or null when it cannot be made (no WebCrypto, no usable address, storage refused):
 * the caller then leaves the way it always did. Call after the wipe, which would take the record too.
 */
export const startProviderSignOut = async (signOut: ProviderSignOut, token: string, endSession: string | null): Promise<string | null> => {
  try {
    const address = new URL(signOut.address)
    if (address.protocol !== 'https:' && address.protocol !== 'http:') { return null }
    const verifier = newCodeVerifier()
    const challenge = await codeChallengeOf(verifier)
    if (challenge === null) { return null }
    const state = `${SIGN_OUT_STATE_PREFIX}${newSocialLoginState()}`
    sessionStorage.setItem(PROVIDER_SIGN_OUT_KEY, JSON.stringify({ endSession, name: signOut.name, path: signOut.path, state, token, verifier } satisfies Trip))

    return socialLoginURL(signOut.address, state, challenge)
  } catch {
    return null
  }
}

/** The record, removed as it is read: one trip, one use, and the ended token does not outlive it. */
const takeTrip = (): Trip | null => {
  try {
    const raw = sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY)
    sessionStorage.removeItem(PROVIDER_SIGN_OUT_KEY)
    const trip = raw === null ? null : JSON.parse(raw) as Partial<Trip>
    if (trip && typeof trip.state === 'string' && typeof trip.token === 'string' && typeof trip.verifier === 'string' && typeof trip.name === 'string' && typeof trip.path === 'string') {
      return { endSession: typeof trip.endSession === 'string' ? trip.endSession : null, name: trip.name, path: trip.path, state: trip.state, token: trip.token, verifier: trip.verifier }
    }
  } catch { /* unreadable: no trip */ }

  return null
}

export interface ProviderReturn {
  code?: string
  error: string | null
  state: string | null
}

/**
 * Where the tab goes after the provider answered: the sign-in page (`/login`) or the provider's own end-session page. Never signs anybody in.
 * A return whose state is not the recorded one is nobody's: spent, and the sign-in page.
 */
export const finishProviderSignOut = async (answer: ProviderReturn, authnBase: string): Promise<string> => {
  const trip = takeTrip()
  if (trip === null || answer.state !== trip.state) { return '/login' }
  const leaveUnconfirmed = trip.endSession ?? '/login'
  if (answer.error !== null) { return answer.error === 'login_required' ? '/login' : leaveUnconfirmed }
  if (answer.code === undefined || answer.code === '' || authnBase === '') { return leaveUnconfirmed }
  try {
    const provider = await withLimit(async (signal) => {
      const response = await fetch(`${authnBase}${trip.path}?name=${encodeURIComponent(trip.name)}`, {
        headers: { Authorization: `Bearer ${trip.token}`, 'X-Auth-Code': answer.code ?? '', 'X-Code-Verifier': trip.verifier },
        method: 'POST',
        signal,
      })
      if (!response.ok) { return 'unconfirmed' }
      const body: unknown = await response.json().catch(() => null)
      const value = typeof body === 'object' && body !== null && 'provider' in body ? (body as { provider: unknown }).provider : null

      return value === 'ended' || value === 'none' ? value : 'unconfirmed'
    }, PROVIDER_SIGN_OUT_LIMIT_MS)

    return provider === 'unconfirmed' ? leaveUnconfirmed : '/login'
  } catch {
    return leaveUnconfirmed
  }
}
