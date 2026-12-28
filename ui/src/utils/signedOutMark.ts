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
/** Where the "signed out here, others unconfirmed" note lives (below), in the tab's own session storage. */
export const SIGNED_OUT_HERE_KEY = 'KrateoSignedOutHere'

export const markSignedOut = (): void => {
  try { localStorage.setItem(SIGNED_OUT_KEY, '1') } catch { /* storage unavailable: nothing to guard with */ }
}

export const clearSignedOut = (): void => {
  try { localStorage.removeItem(SIGNED_OUT_KEY) } catch { /* ignore */ }
  try { sessionStorage.removeItem(SIGNED_OUT_HERE_KEY) } catch { /* ignore */ }
}

export const wasSignedOut = (): boolean => {
  try {
    return localStorage.getItem(SIGNED_OUT_KEY) !== null
  } catch {
    return false
  }
}

/**
 * "You signed out here, and the portal could not confirm that your other devices were signed out too" (utils/endSession `unconfirmed`).
 *
 * Written by signOut AFTER the wipe, for the sign-in page the same tab is sent to, and read ONCE there. SESSION storage, not local: it is
 * the tab that just signed out that shows it, never another tab and never a person who sits down at the same computer later (the tab's
 * storage goes with the tab). It holds no name and no identity, only that this happened. Any sign-in removes it (`clearSignedOut`).
 */
export const markSignedOutHere = (): void => {
  try { sessionStorage.setItem(SIGNED_OUT_HERE_KEY, '1') } catch { /* storage unavailable: the note is not shown */ }
}

/** Whether the note is there, leaving it (a render may read twice). The page takes it away with `takeSignedOutHere` once it is on screen. */
export const peekSignedOutHere = (): boolean => {
  try {
    return sessionStorage.getItem(SIGNED_OUT_HERE_KEY) !== null
  } catch {
    return false
  }
}

/** Reads the note and takes it away: it is shown once. */
export const takeSignedOutHere = (): boolean => {
  try {
    const there = sessionStorage.getItem(SIGNED_OUT_HERE_KEY) !== null
    sessionStorage.removeItem(SIGNED_OUT_HERE_KEY)

    return there
  } catch {
    return false
  }
}
