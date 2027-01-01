/**
 * The session dialog's sign-in for a redirect method, in a small WINDOW, so the page behind it (a form being filled in, the rail, a drawer)
 * stays exactly as it is. It is the step-up window's design (stepup/popupVerify.ts) for a sign-in:
 *
 *  - `openResumeWindow` is called SYNCHRONOUSLY from the click: the window is opened first, with nothing in it, because that is what survives a
 *    popup blocker; only then, asynchronously, are the PKCE verifier and the `resume.` state made and the window sent to the strategy's
 *    authorization address. A `null` return means the browser refused the window.
 *  - The verifier and the state live in this closure, in memory, and nowhere else: not localStorage, not sessionStorage, not the window. The window
 *    (the /auth callback route) only forwards `{type, code, state}` to this origin with `postMessage` and closes; it exchanges nothing and signs
 *    nothing in. This side accepts a message only from its own origin, only from the window it opened, and only for the state it sent (one use).
 *  - The exchange is the callback page's own (utils/socialExchange), made HERE. Its answer, the session, goes straight to the caller: it never
 *    travels through the window, an address, a log or a storage written by this module.
 *  - A sign-in that asks for a second step does not finish here: the outcome says so and nothing is left behind (no stored state, no verifier,
 *    no window, no listener).
 */
import type { AuthModeType, AuthResponseType } from '../../pages/Login/Login.types'
import { codeChallengeOf, newCodeVerifier, newSocialLoginState, socialLoginURL, usesPkce } from '../../pages/Login/SocialLogin/SocialLogin'
import { cancelVerifyPopup } from '../../stepup/popupVerify'
import { failureTitleOf, loginFailureCauseOf } from '../../utils/loginFailureCause'
import { popupFeatures } from '../../utils/popupFeatures'
import { exchangeAuthorizationCode } from '../../utils/socialExchange'

/** The `state` of every sign-in window request starts with this, so the callback can tell it from a login return and a step-up one. */
export const RESUME_STATE_PREFIX = 'resume.'
/** The name of the window, so a second open reuses it and the callback page can tell it is that one. */
export const RESUME_WINDOW_NAME = 'krateo-resume'
/** The message the callback page sends to its opener. */
export const RESUME_MESSAGE = 'krateo-resume'

export interface ResumeMessage {
  type: typeof RESUME_MESSAGE
  code?: string
  state: string
  /** Only when the provider refused or the callback had no code. */
  error?: string
}

export const isResumeState = (state: string | null): boolean => state !== null && state.startsWith(RESUME_STATE_PREFIX)

/** The sign-in service was busy: when a new attempt may start (epoch ms), or at once when it named no wait. */
export interface ResumeBusy { retryAt?: number }

export type ResumeOutcome =
  | { kind: 'signed-in'; login: AuthResponseType }
  /** The window was closed before a message arrived. */
  | { kind: 'closed' }
  /** The sign-in needs a second step, which cannot finish in the window. */
  | { kind: 'second-step' }
  /** Refused, unreachable, or not a session. `refusal` is the plain sentence of a refusal the person must read (a cluster policy), never a status. */
  | { kind: 'failed'; busy?: ResumeBusy; refusal?: string }
  /** The window could not be prepared (no PKCE in this browser, or no authorization address). */
  | { kind: 'unavailable' }

export interface ResumeSession {
  /** Settles once, with how the window ended. */
  done: Promise<ResumeOutcome>
  focus: () => void
  /** Close the window and stop listening; `done` settles `closed`. */
  cancel: () => void
}

export interface ResumeDeps {
  open: (url: string, name: string, features: string) => Window | null
  origin: string
}

/** How often the portal looks for a closed window (it gets no event for that). */
const CLOSED_POLL_MS = 500

const realDeps = (): ResumeDeps => ({ open: (url, name, features) => window.open(url, name, features), origin: window.location.origin })

let active: ResumeSession | null = null

const isLogin = (value: unknown): value is AuthResponseType => typeof value === 'object' && value !== null && !Array.isArray(value)

/**
 * Open the window and track it. Call it from the click handler itself, with nothing awaited before it. Null when the browser blocked the
 * window. At most one window: a second call while one is open brings that one forward and returns it.
 */
export const openResumeWindow = (method: AuthModeType, authnBase: string, deps: ResumeDeps = realDeps()): ResumeSession | null => {
  if (active) {
    active.focus()
    return active
  }
  // The sign-in goes first: a step-up window left open would sit under the dialog.
  cancelVerifyPopup()
  const popup = deps.open('', RESUME_WINDOW_NAME, popupFeatures())
  if (popup === null) { return null }

  let state: string | null = null
  let verifier: string | null = null
  let settled = false
  let exchanging = false
  let closedSeen = false
  let finish: (outcome: ResumeOutcome) => void = () => undefined
  const done = new Promise<ResumeOutcome>((resolve) => { finish = resolve })
  const handlers = { message: (_event: MessageEvent) => undefined as void }
  const listener = (event: MessageEvent) => { handlers.message(event) }
  const poll: { timer?: ReturnType<typeof setInterval> } = {}

  const closeWindow = () => {
    try { popup.close() } catch { /* already gone */ }
  }
  const settle = (outcome: ResumeOutcome) => {
    if (settled) { return }
    settled = true
    window.removeEventListener('message', listener)
    clearInterval(poll.timer)
    state = null
    verifier = null
    active = null
    finish(outcome)
  }

  const exchange = async (code: string, sentVerifier: string | null): Promise<ResumeOutcome> => {
    try {
      const { ok, parsed, retryAfter, status } = await exchangeAuthorizationCode(authnBase, {
        code,
        name: method.name,
        url: method.path,
        ...(sentVerifier === null ? {} : { codeVerifier: sentVerifier }),
      })
      if (ok) { return isLogin(parsed) ? { kind: 'signed-in', login: parsed } : { kind: 'failed' } }
      const cause = loginFailureCauseOf(status, parsed, 'redirect', { retryAfter })
      if (cause.reason === 'SecondFactorRequired') { return { kind: 'second-step' } }
      if (cause.action === 'busy') { return { busy: { retryAt: cause.retryAt }, kind: 'failed', refusal: cause.text } }
      // A session another device had just ended: said as the page says it, its title and its one sentence, with the way on the dialog already has.
      if (cause.reason === 'SessionEnded') { return { kind: 'failed', refusal: `${failureTitleOf(cause)}. ${cause.text}` } }
      return cause.action === 'policy-refused' ? { kind: 'failed', refusal: cause.text } : { kind: 'failed' }
    } catch {
      return { kind: 'failed' }
    }
  }

  handlers.message = (event) => {
    const data = event.data as Partial<ResumeMessage> | null
    // Only this origin, only THIS window, only the state it was sent with: anything else is not for us and changes nothing.
    if (event.origin !== deps.origin || event.source !== popup || data?.type !== RESUME_MESSAGE || state === null || data.state !== state) { return }
    if (typeof data.code !== 'string' || data.code === '') {
      closeWindow()
      settle({ kind: 'failed' })
      return
    }
    // A single use: a second message with the same state finds nothing to do.
    const { code } = data
    const sentVerifier = verifier
    state = null
    verifier = null
    exchanging = true
    closeWindow()
    void exchange(code, sentVerifier).then(settle)
  }

  poll.timer = setInterval(() => {
    // The window closes itself right after it posts, so a close is believed only when seen on two polls with no message in between.
    if (!popup.closed || exchanging || settled) { return }
    if (closedSeen) { settle({ kind: 'closed' }) }
    closedSeen = true
  }, CLOSED_POLL_MS)
  window.addEventListener('message', listener)

  const session: ResumeSession = {
    cancel: () => {
      closeWindow()
      settle({ kind: 'closed' })
    },
    done,
    focus: () => { try { popup.focus() } catch { /* not focusable */ } },
  }
  active = session

  void (async () => {
    const address = method.extensions?.authCodeURL
    if (!address) {
      closeWindow()
      settle({ kind: 'unavailable' })
      return
    }
    let nextVerifier: string | null = null
    let challenge: string | null = null
    if (await usesPkce(method.kind, authnBase)) {
      nextVerifier = newCodeVerifier()
      challenge = await codeChallengeOf(nextVerifier)
      // An OIDC sign-in requires the challenge: without one it is not started, as the page's own sign-in button is not offered.
      if (challenge === null && method.kind === 'oidc') {
        closeWindow()
        settle({ kind: 'unavailable' })
        return
      }
    }
    if (settled) { return }
    // The verifier is kept IFF the challenge goes on the request (socialLoginURL sends it only when one was computed).
    verifier = challenge === null ? null : nextVerifier
    state = `${RESUME_STATE_PREFIX}${newSocialLoginState()}`
    popup.location.href = socialLoginURL(address, state, challenge)
  })()

  return session
}

/** Test seam: forget a window left open by a test. */
export const resetResumeWindowForTests = (): void => { active = null }
