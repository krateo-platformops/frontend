/**
 * The step-up code step in a POPUP window, tracked by the portal.
 *
 * `openVerifyPopup` is called SYNCHRONOUSLY from the click that asked to verify: the window is opened first (with
 * nothing in it) because that is what survives a popup blocker, and only then, asynchronously, are the PKCE
 * verifier and the `stepup.` state made and the window sent to authn's step-up request. A `null` return means the
 * browser refused the window; the caller falls back to the redirect.
 *
 * The verifier lives in this closure, in memory, and nowhere else: not sessionStorage, not the popup. The popup
 * (the existing OIDC callback route) only forwards `{type, code, state}` back with `postMessage` to this origin.
 * This side accepts a message only from its own origin AND for the state it sent, then does the exchange exactly
 * as the redirect return does (exchangeStepUpCode: same refusals, same username comparison, same in-memory
 * credential). The popup never exchanges anything.
 */
import { codeChallengeOf, newCodeVerifier, newSocialLoginState, socialLoginURL } from '../pages/Login/SocialLogin/SocialLogin'
import { getUserInfo } from '../utils/getUserInfo'
import { popupFeatures } from '../utils/popupFeatures'

import { type ExchangeFailure, exchangeStepUpCode, type StepUpOffer } from './stepUpFlow'
import { STEP_UP_STATE_PREFIX } from './stepUpPending'

/** The name of the popup window, so a second open reuses it and the callback page can tell it is that one. */
export const STEP_UP_POPUP_NAME = 'krateo-stepup'

/** The message the callback page sends to its opener. */
export const STEP_UP_MESSAGE = 'krateo-stepup'

export interface StepUpMessage {
  type: typeof STEP_UP_MESSAGE
  code?: string
  state: string
  /** Only when the provider refused or the callback had no code. */
  error?: string
}

export type PopupOutcome =
  | { kind: 'verified' }
  /** The window was closed before a message arrived. */
  | { kind: 'closed' }
  /** `busy` comes with `reason: 'busy'`: the sentence to show, and when a new attempt may start (epoch ms), if the service named a wait. */
  | { kind: 'failed'; busy?: { retryAt?: number; text: string }; reason: ExchangeFailure }
  /** The page this window was meant to open could not be prepared (no PKCE in this browser). */
  | { kind: 'unavailable' }

export interface PopupSession {
  /** Settles once, with how the window ended. */
  done: Promise<PopupOutcome>
  focus: () => void
  /** Close the window and stop listening; `done` settles `closed`. */
  cancel: () => void
}

/** How often the portal looks for a closed window (it gets no event for that). */
const CLOSED_POLL_MS = 500

let active: PopupSession | null = null

export interface PopupDeps {
  open: (url: string, name: string, features: string) => Window | null
  origin: string
  sessionUsername: () => string | undefined
}

const realDeps = (): PopupDeps => ({
  open: (url, name, features) => window.open(url, name, features),
  origin: window.location.origin,
  sessionUsername: () => getUserInfo().username,
})

/**
 * Open the window and track it. Call it from the click handler itself, with nothing awaited before it.
 * Returns null when the browser blocked the window. At most one window at a time: a second call while one is
 * open brings that one forward and returns it.
 */
export const openVerifyPopup = (
  offer: Extract<StepUpOffer, { ok: true }>,
  acr: string,
  authnBase: string,
  deps: PopupDeps = realDeps(),
  redone = false,
  secondRound = false,
): PopupSession | null => {
  if (active) {
    active.focus()
    return active
  }
  const popup = deps.open('', STEP_UP_POPUP_NAME, popupFeatures())
  if (popup === null) { return null }

  let state: string | null = null
  let verifier: string | null = null
  let settled = false
  // opening (the PKCE step) and waiting (the person is verifying) can end as "closed"; exchanging cannot.
  let exchanging = false
  let closedSeen = false
  let finish: (outcome: PopupOutcome) => void = () => undefined
  const done = new Promise<PopupOutcome>((resolve) => { finish = resolve })
  // The handlers are reached through this object so each can be defined before the one that needs it.
  const handlers = { message: (_event: MessageEvent) => undefined as void }
  const listener = (event: MessageEvent) => { handlers.message(event) }
  const poll: { timer?: ReturnType<typeof setInterval> } = {}

  const closePopup = () => {
    try { popup.close() } catch { /* already gone */ }
  }
  const settle = (outcome: PopupOutcome) => {
    if (settled) { return }
    settled = true
    window.removeEventListener('message', listener)
    clearInterval(poll.timer)
    active = null
    finish(outcome)
  }

  handlers.message = (event) => {
    const data = event.data as Partial<StepUpMessage> | null
    // Only this origin, only THIS window, only the state it was sent with: anything else is not for us and changes nothing.
    if (event.origin !== deps.origin || event.source !== popup || data?.type !== STEP_UP_MESSAGE || state === null || data.state !== state) { return }
    const username = deps.sessionUsername()
    if (typeof data.code !== 'string' || data.code === '' || !username) {
      closePopup()
      settle({ kind: 'failed', reason: 'refused' })
      return
    }
    // A single use: a second message with the same state finds nothing to do.
    const { code } = data
    const sentVerifier = verifier
    state = null
    verifier = null
    exchanging = true
    closePopup()
    void exchangeStepUpCode({ acr, authnBase, code, offer, redone, secondRound, sessionUsername: username, verifier: sentVerifier })
      .then((result) => {
        if (result.ok) {
          settle({ kind: 'verified' })
          return
        }
        const { notice, reason } = result
        settle({ ...(reason === 'busy' ? { busy: { retryAt: notice.retryAt, text: notice.text ?? '' } } : {}), kind: 'failed', reason })
      })
  }

  poll.timer = setInterval(() => {
    // A window that closed while the exchange is under way is not "closed without finishing". The window closes
    // itself right after it posts, so a close is believed only when seen on two polls with no message in between.
    if (!popup.closed || exchanging || settled) { return }
    if (closedSeen) { settle({ kind: 'closed' }) }
    closedSeen = true
  }, CLOSED_POLL_MS)
  window.addEventListener('message', listener)

  const session: PopupSession = {
    cancel: () => {
      closePopup()
      settle({ kind: 'closed' })
    },
    done,
    focus: () => { try { popup.focus() } catch { /* not focusable */ } },
  }
  active = session

  void (async () => {
    const nextVerifier = newCodeVerifier()
    const challenge = await codeChallengeOf(nextVerifier)
    if (challenge === null) {
      closePopup()
      settle({ kind: 'unavailable' })
      return
    }
    if (settled) { return }
    verifier = nextVerifier
    state = `${STEP_UP_STATE_PREFIX}${newSocialLoginState()}`
    popup.location.href = socialLoginURL(offer.authCodeURL, state, challenge)
  })()

  return session
}

/** Close the verification window, when one is open: the session dialog's own sign-in window goes first, and this one would sit under it. */
export const cancelVerifyPopup = (): void => { active?.cancel() }

/** Test seam: forget a window left open by a test. */
export const resetPopupForTests = (): void => { active = null }
