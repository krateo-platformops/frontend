/**
 * How long the sign-in surfaces wait for authn, and what they say while they do.
 *
 * WHY THIS EXISTS. Every sign-in read (`/strategies`, the credential call) was a bare `fetch`, which has no
 * limit: an authn that accepts the connection and never answers left the page on its loading placeholder for as
 * long as the browser waited — minutes — with nothing to tell a slow page from a broken one. A refused connection
 * and an error status were already explained; a request that never ends was neither.
 *
 * Two thresholds, one implementation for every surface (login page, callback page, session-resume modal):
 *   - after SIGN_IN_SLOW_MS the page SAYS it is still waiting (`useSlowAnswer`) and keeps waiting, so the form
 *     appears the moment a late answer comes;
 *   - after SIGN_IN_LIMIT_MS the read is aborted (`withLimit`) and the surface shows the failure it already
 *     has for an authn it cannot reach.
 *
 * A CREDENTIAL SIGN-IN IS NEVER RETRIED HERE. An aborted request may well have reached authn and been
 * processed; repeating it on the person's behalf is not ours to decide. They are shown the failure and choose.
 */
import { useEffect, useState } from 'react'

/** After this long without an answer the page says it is still waiting. */
export const SIGN_IN_SLOW_MS = 5000
/** After this long the read is aborted and reads as an unreachable service. */
export const SIGN_IN_LIMIT_MS = 30000

/** The call ended because it got no answer within the limit. */
export class SignInTimedOut extends Error {
  constructor() {
    super('the sign-in service gave no answer in time')
    this.name = 'SignInTimedOut'
  }
}

/**
 * Runs `run` with an AbortSignal and gives up after `limitMs`: aborts it and rejects with SignInTimedOut.
 * `run` should cover the body read too, since an answer that stalls mid-body is no answer. The rejection does
 * not depend on `run` honouring the signal.
 */
export const withLimit = <T>(run: (signal: AbortSignal) => Promise<T>, limitMs: number = SIGN_IN_LIMIT_MS): Promise<T> => (
  new Promise<T>((resolve, reject) => {
    const controller = new AbortController()
    const timer = setTimeout(() => {
      controller.abort()
      reject(new SignInTimedOut())
    }, limitMs)
    run(controller.signal).then(resolve, reject).finally(() => { clearTimeout(timer) })
  })
)

/** True once `waiting` has held for `afterMs`; false again as soon as it stops. */
export const useSlowAnswer = (waiting: boolean, afterMs: number = SIGN_IN_SLOW_MS): boolean => {
  const [slow, setSlow] = useState(false)
  useEffect(() => {
    if (!waiting) {
      setSlow(false)
      return
    }
    const timer = setTimeout(() => { setSlow(true) }, afterMs)
    return () => { clearTimeout(timer) }
  }, [waiting, afterMs])
  return waiting && slow
}
