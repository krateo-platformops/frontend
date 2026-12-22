/**
 * "The person has just signed out in this browser."
 *
 * Written by signOut AFTER it has wiped the client stores (so the wipe does not take it too), and
 * removed when a sign-in starts or finishes. While it is there, a return from the identity provider that
 * this browser did not start (pages/Auth) is NOT answered with a silent fresh sign-in: after signing out,
 * the login page is the right place to land, not a way back in that needs no typing.
 *
 * Local storage, not session storage: the return it guards can arrive in a tab of its own, and the
 * sign-out may have happened in another one. It holds no secret and no identity, only that a sign-out
 * happened.
 */
export const SIGNED_OUT_KEY = 'KrateoSignedOut'

export const markSignedOut = (): void => {
  try { localStorage.setItem(SIGNED_OUT_KEY, '1') } catch { /* storage unavailable: nothing to guard with */ }
}

export const clearSignedOut = (): void => {
  try { localStorage.removeItem(SIGNED_OUT_KEY) } catch { /* ignore */ }
}

export const wasSignedOut = (): boolean => {
  try {
    return localStorage.getItem(SIGNED_OUT_KEY) !== null
  } catch {
    return false
  }
}
