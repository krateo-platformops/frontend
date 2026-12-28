/**
 * "This tab is ending the person's session" (the click on Sign out, until the page leaves).
 *
 * From the click on, this tab is the one that ends the session, so nothing else may act on it: the live streams are closed here (and
 * not reopened), a 401 that the end itself causes (the server answers SessionEnded to the stream the click just ended) raises no
 * "session expired" dialog, and the Sign out buttons say what is happening and cannot be pressed twice. The page leaves at the end
 * (a hard redirect), which resets all of this; nothing here is ever cleared by hand outside tests.
 */
let ending = false
const listeners = new Set<() => void>()

export const isSessionEnding = (): boolean => ending

/** Be told once, when the end begins (to close what holds the session open). Returns the unsubscribe. */
export const onSessionEnding = (listener: () => void): (() => void) => {
  listeners.add(listener)

  return () => { listeners.delete(listener) }
}

/** The end begins. Idempotent: only the first call tells the listeners. One that throws does not stop the others. */
export const beginSessionEnding = (): void => {
  if (ending) { return }
  ending = true
  listeners.forEach((listener) => {
    try {
      listener()
    } catch { /* a listener that cannot close its stream must not stop the sign-out */ }
  })
}

/** Test-only. */
export const __resetSessionEnding = (): void => { ending = false }
