/**
 * The step-up trip: out to the sign-in provider (`startStepUp`) and back (`handleStepUpReturn`).
 *
 * OUT. The portal asks the provider for the stronger sign-in with authn's own step-up request
 * (`stepUpAuthCodeURL`, from `GET /strategies`, which already carries `acr_values` and `max_age`), with the
 * portal's OWN `state` and a PKCE challenge (authn keeps neither). The tab remembers only what stepUpPending.ts
 * lists, then leaves by a full redirect. A popup is not used.
 *
 * BACK. The OIDC callback (same redirect_uri as login) hands the return here when `state` carries the step-up
 * prefix. The portal checks the `state` against the trip THIS TAB made, posts the code to authn's
 * `/oidc/stepup`, checks the credential is for the person who is signed in, and keeps it in memory.
 * It never sends the gated request itself: the page reopens the same dialog and one click does that.
 */
import { t } from '../i18n'
import type { AuthModeType } from '../pages/Login/Login.types'
import { newCodeVerifier, codeChallengeOf, newSocialLoginState, socialLoginURL } from '../pages/Login/SocialLogin/SocialLogin'
import { accountCannotReachLevel, AUTH_FAILURE_REASONS, authFailureCauseOf } from '../utils/authFailureCause'
import { getUserInfo } from '../utils/getUserInfo'
import { LOGIN_FAILURE_TITLE, loginFailureCauseOf, strategiesFailureOf } from '../utils/loginFailureCause'
import { parseRetryAfter } from '../utils/retryAfter'
import { retryAtOf } from '../utils/signInHold'
import { withLimit } from '../utils/signInLimit'
import { fetchStrategies, strategiesFailureFrom } from '../utils/strategies'

import { holdCredential, STEP_UP_GROUP, stepUpClaimsOf } from './stepUpCredential'
import { showStepUpNotice, type StepUpNotice } from './stepUpNotice'
import {
  type AfterReturn,
  type PendingAction,
  type PendingStepUp,
  requestResume,
  safeReturnPath,
  savePending,
  STEP_UP_STATE_PREFIX,
  takePending,
} from './stepUpPending'
import { writeVerifiedNote } from './verifiedNote'

/** How the person signed in, from the login response kept as `K_user`. Null for a session that predates it. */
export const sessionStrategy = (): { kind: string; name?: string } | null => {
  try {
    const raw = localStorage.getItem('K_user')
    if (!raw) { return null }
    const { strategy } = JSON.parse(raw) as { strategy?: { kind?: unknown; name?: unknown } }
    if (typeof strategy?.kind !== 'string') { return null }
    return { kind: strategy.kind, ...(typeof strategy.name === 'string' ? { name: strategy.name } : {}) }
  } catch {
    return null
  }
}

export type StepUpOffer =
  | { ok: true; authCodeURL: string; path: string; name: string; acrValues: string[] }
  /** `unavailable`: /strategies could not be read, so nothing is known (not the same as "not configured"). */
  | { ok: false; reason: 'not-configured' }
  | { ok: false; reason: 'unavailable'; title: string; text: string }

/**
 * Whether, and how, the step-up the person's own sign-in supports can be offered: only for the OIDC strategy
 * they came in by, and only when authn advertises a `stepUpAuthCodeURL` and `stepUpPath` for it. Basic, LDAP and
 * OAuth sign-ins have none.
 */
export const resolveStepUpOffer = async (authnBase: string): Promise<StepUpOffer> => {
  const strategy = sessionStrategy()
  if (strategy?.kind !== 'oidc' || !authnBase) { return { ok: false, reason: 'not-configured' } }
  let methods: AuthModeType[]
  try {
    methods = await fetchStrategies(`${authnBase}/strategies`)
  } catch (error) {
    const cause = strategiesFailureOf(strategiesFailureFrom(error), 'callback')
    return { ok: false, reason: 'unavailable', text: cause.text, title: LOGIN_FAILURE_TITLE[cause.action] }
  }
  const entry = methods.find((method) => method.kind === 'oidc' && (strategy.name === undefined || method.name === strategy.name))
  const authCodeURL = entry?.extensions?.stepUpAuthCodeURL
  const path = entry?.extensions?.stepUpPath
  if (!entry || !authCodeURL || !path) { return { ok: false, reason: 'not-configured' } }
  return {
    acrValues: (entry.extensions?.stepUpAcrValues ?? '').split(/\s+/).filter(Boolean),
    authCodeURL,
    name: entry.name,
    ok: true,
    path,
  }
}

/** The notice for an offer that is not one. */
export const noticeForNoOffer = (offer: Extract<StepUpOffer, { ok: false }>): Omit<StepUpNotice, 'id'> =>
  (offer.reason === 'not-configured' ? { kind: 'not-configured' } : { kind: 'failed', text: offer.text, title: offer.title })

/**
 * Leave for the provider. Saves the trip first, then redirects the whole tab. Resolves `false` (and leaves
 * nothing saved) when this browser cannot make a PKCE challenge, which an OIDC step-up always needs.
 */
export const startStepUp = async (
  offer: Extract<StepUpOffer, { ok: true }>,
  trip: { acr: string; action: PendingAction | null; after?: AfterReturn; returnTo: string; redone?: boolean; secondRound?: boolean },
  assign: (url: string) => void = (url) => { window.location.assign(url) },
): Promise<boolean> => {
  const verifier = newCodeVerifier()
  const challenge = await codeChallengeOf(verifier)
  if (challenge === null) { return false }
  const state = `${STEP_UP_STATE_PREFIX}${newSocialLoginState()}`
  savePending({ acr: trip.acr, action: trip.action, ...(trip.after && !trip.action ? { after: trip.after } : {}), at: Date.now(), ...(trip.redone ? { redone: true } : {}), ...(trip.secondRound ? { secondRound: true } : {}), returnTo: trip.returnTo, state, verifier })
  assign(socialLoginURL(offer.authCodeURL, state, challenge))
  return true
}

/** What authn's refusal of the step-up code means for the person (utils/authFailureCause.ts, origin 'step-up-exchange'). */
const noticeForExchangeFailure = (
  status: number,
  body: unknown,
  retry: NonNullable<StepUpNotice['retry']>,
): Omit<StepUpNotice, 'id'> => {
  const first = authFailureCauseOf(body, { origin: 'step-up-exchange' })
  // The same cause as at sign-in, and not the account's: one more round with the same step-up address (`retry` carries the trip, now marked).
  if (first.reason === AUTH_FAILURE_REASONS.secondFactorRequired) { return { kind: 'second-factor', retry: { ...retry, secondRound: true } } }
  // InsufficientAssurance after the trip is the account's limit, not a prompt to repeat: it is offered once,
  // so this is already the answer to a trip that was made.
  const cause = first.reason === AUTH_FAILURE_REASONS.insufficientAssurance ? accountCannotReachLevel(first.reason) : first
  switch (cause.action) {
    case 'configuration-fault':
      return { kind: cause.reason === AUTH_FAILURE_REASONS.insufficientAssurance ? 'cannot-reach' : 'not-configured' }
    case 'step-up':
      // The redo this offers is the only one: a trip made as that redo (`redone`) that is Stale again is handled by the caller.
      return { kind: 'stale', retry: { ...retry, redone: true } }
    case 'server-fault':
      return { kind: 'failed', text: t('app.auth.failure.server-fault.description'), title: t('app.auth.failure.server-fault.title') }
    default: {
      const login = loginFailureCauseOf(status, body, 'redirect')
      return { kind: 'failed', text: login.text, title: LOGIN_FAILURE_TITLE[login.action] }
    }
  }
}

/** Why a code could not be turned into a held credential. */
export type ExchangeFailure = 'busy' | 'unreachable' | 'refused' | 'blocked' | 'session-ended' | 'different-person' | 'not-configured' | 'cannot-reach' | 'stale' | 'second-factor' | 'second-factor-refused'

export type ExchangeResult =
  | { ok: true }
  /** `notice` is what the redirect return shows for it; the popup dialog speaks for `reason` itself where it has words. */
  | { ok: false; reason: ExchangeFailure; notice: Omit<StepUpNotice, 'id'> }

/**
 * Post an authorization code to authn's step-up exchange and, if it is accepted AND is for the person signed in
 * here, hold the credential (in memory only). Shared by the redirect return and the popup, so both refuse and
 * compare the same way. Never throws, never sends the gated request.
 */
export const exchangeStepUpCode = async ({ acr, authnBase, code, offer, redone, retry, secondRound, sessionUsername, verifier }: {
  acr: string
  authnBase: string
  code: string
  offer: Extract<StepUpOffer, { ok: true }>
  /** This exchange answers a verification that was itself the redo of a Stale one. */
  redone?: boolean
  /** This exchange answers the one more round a SecondFactorRequired earned. */
  secondRound?: boolean
  retry?: NonNullable<StepUpNotice['retry']>
  sessionUsername: string
  verifier: string | null
}): Promise<ExchangeResult> => {
  let response: Response
  let body: unknown
  try {
    // Limited like the sign-in's own exchange, body included: without an answer the page that waits for it would wait for as long as the browser does.
    ({ body, response } = await withLimit(async (signal) => {
      const answer = await fetch(`${authnBase}${offer.path}?name=${encodeURIComponent(offer.name)}`, {
        headers: {
          'X-Auth-Code': code,
          ...(verifier === null ? {} : { 'X-Code-Verifier': verifier }),
        },
        method: 'POST',
        signal,
      })
      return { body: await answer.json().catch(() => null) as unknown, response: answer }
    }))
  } catch {
    const cause = strategiesFailureOf({ kind: 'unreachable' }, 'callback')
    return { notice: { kind: 'failed', text: cause.text, title: LOGIN_FAILURE_TITLE[cause.action] }, ok: false, reason: 'unreachable' }
  }

  if (!response.ok) {
    // The service was busy (utils/loginFailureCause.ts, `busy`): nothing was decided about the person, the level or the trip, so the repeat
    // keeps what this one was (a redo, a second round) and what it was for. Its code is not sent again: the repeat is a new trip.
    const classified = loginFailureCauseOf(response.status, body, 'redirect')
    if (classified.action === 'busy') {
      const trip = { ...(retry ?? { acr, action: null, returnTo: '/' }), ...(redone ? { redone } : {}), ...(secondRound ? { secondRound } : {}) }
      const text = classified.reason === 'SignerTimeout' ? t('app.stepup.dialog.signer-timeout.text') : classified.text
      return {
        notice: { kind: 'busy', retry: trip, retryAt: retryAtOf(parseRetryAfter(response.headers.get('Retry-After'))), text, title: t('app.stepup.dialog.closed.title') },
        ok: false,
        reason: 'busy',
      }
    }
    const notice = noticeForExchangeFailure(response.status, body, retry ?? { acr, action: null, returnTo: '/' })
    // Two causes that no second verification can change, said once and never offered again: the account is blocked (403
    // AccountBlocked), or the sign-in itself was ended (401 SessionEnded). This module only names them: what happens next is
    // the caller's, and through the transport in context (a signed-in page raises its sign-in surface, a public page only
    // shows the notice), because the session resume must not be reachable from here. Nothing is retried by itself.
    const refusal = classified.reason
    if (response.status === 403 && refusal === 'AccountBlocked') { return { notice, ok: false, reason: 'blocked' } }
    if (response.status === 401 && refusal === 'SessionEnded') { return { notice, ok: false, reason: 'session-ended' } }
    // Stale AGAIN, straight after the one redo: authn checks the age of the sign-in at the exchange whether or not
    // it asked for a maximum, so a fresh verification still too old is the realm's setup, not the person's to repeat.
    // Said as the administrator's "not configured" outcome (the existing words), and never offered again.
    if (notice.kind === 'stale' && redone) { return { notice: { kind: 'not-configured' }, ok: false, reason: 'not-configured' } }
    // The second factor asked for AGAIN straight after its one more round: the sign-in service did not report a second factor, so the person is told to try once more and then to ask the administrator.
    // Never another round by itself; the button starts from the beginning (a trip not marked as a round).
    if (notice.kind === 'second-factor' && secondRound) {
      const { retry: marked } = notice
      const fresh = { acr: marked?.acr ?? acr, action: marked?.action ?? null, returnTo: marked?.returnTo ?? '/' }
      return { notice: { kind: 'second-factor-refused', retry: fresh }, ok: false, reason: 'second-factor-refused' }
    }
    const reason: ExchangeFailure = notice.kind === 'not-configured' || notice.kind === 'cannot-reach' || notice.kind === 'stale' || notice.kind === 'second-factor' ? notice.kind : 'refused'
    return { notice, ok: false, reason }
  }

  const token = (body as { accessToken?: unknown } | null)?.accessToken
  const claims = typeof token === 'string' ? stepUpClaimsOf(token) : null
  if (typeof token !== 'string' || claims === null || claims.expiresAt <= Date.now()) {
    return { notice: { kind: 'failed', text: t('app.auth.failure.server-fault.description'), title: t('app.auth.failure.server-fault.title') }, ok: false, reason: 'refused' }
  }
  // The credential is for whoever the provider authenticated. If that is not the person signed in here it is
  // discarded unseen: it is never held, never sent.
  if (claims.username !== sessionUsername) { return { notice: { kind: 'different-person' }, ok: false, reason: 'different-person' } }
  if (!claims.groups.includes(STEP_UP_GROUP)) { return { notice: { kind: 'cannot-reach' }, ok: false, reason: 'cannot-reach' } }

  holdCredential({ acr, expiresAt: claims.expiresAt, token, username: claims.username })
  return { ok: true }
}

/** Where a step-up return ends up, and what to tell the person. */
export interface StepUpReturn {
  returnTo: string
  notice?: Omit<StepUpNotice, 'id'>
  /** Verified, and nothing reopens: what the page says above its content (stepup/verifiedNote.ts). */
  back?: AfterReturn
}

const NOT_USED: Omit<StepUpNotice, 'id'> = { kind: 'not-used' }

/** Whether a callback's `state` is a step-up return's (by prefix), as opposed to a login's. */
export const isStepUpState = (state: string | null): boolean => state !== null && state.startsWith(STEP_UP_STATE_PREFIX)

/**
 * Finish a step-up return. Always spends the saved trip, whatever the outcome. Never throws.
 *
 * `params` are the callback's query: `code`, `state`, and the provider's `error` when it refused.
 */
export const handleStepUpReturn = async (
  params: { code: string | null; state: string | null; error: string | null },
  authnBase: string,
): Promise<StepUpReturn> => {
  const pending: PendingStepUp | null = takePending()
  // THIS TAB's own check: the state must be exactly the one it sent. A different tab, an old link, a reused
  // `state` all fail here, and nothing is exchanged.
  if (pending === null || params.state !== pending.state) { return { notice: NOT_USED, returnTo: '/' } }
  const returnTo = safeReturnPath(pending.returnTo)
  const sessionUsername = getUserInfo().username
  if (!sessionUsername) { return { notice: NOT_USED, returnTo: '/' } }
  // The provider answered with an error (the person cancelled, or it refused): nothing to exchange.
  if (params.error !== null || !params.code) { return { notice: NOT_USED, returnTo } }

  const offer = await resolveStepUpOffer(authnBase)
  if (!offer.ok) { return { notice: noticeForNoOffer(offer), returnTo } }

  const exchanged = await exchangeStepUpCode({
    acr: pending.acr, authnBase, code: params.code, offer, redone: pending.redone, retry: { acr: pending.acr, action: pending.action, after: pending.after, returnTo }, secondRound: pending.secondRound, sessionUsername, verifier: pending.verifier,
  })
  if (!exchanged.ok) { return { notice: exchanged.notice, returnTo } }
  if (pending.action) { requestResume({ acr: pending.acr, action: pending.action }) }
  return { returnTo, ...(!pending.action && pending.after ? { back: pending.after } : {}) }
}

/** Apply a return: show its notice, if any. The caller navigates to `returnTo`. */
export const announceStepUpReturn = (result: StepUpReturn): void => {
  if (result.notice) { showStepUpNotice(result.notice) }
  if (result.back) { writeVerifiedNote(result.back) }
}
