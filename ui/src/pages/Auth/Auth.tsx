import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button, Result, Space, Spin, Typography } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { isResumeState, RESUME_MESSAGE, RESUME_WINDOW_NAME, type ResumeMessage } from '../../components/SessionResume/resumeWindow'
import { useConfigContext } from '../../context/ConfigContext'
import useCatchError from '../../hooks/useCatchError'
import { useTranslation } from '../../i18n'
import { FontAwesomeIcon } from '../../icons/FontAwesomeIcon'
import { STEP_UP_MESSAGE, STEP_UP_POPUP_NAME, type StepUpMessage } from '../../stepup/popupVerify'
import { dropOnSessionChange } from '../../stepup/stepUpCredential'
import { announceStepUpReturn, handleStepUpReturn, isStepUpState } from '../../stepup/stepUpFlow'
import { isRedirectTripState, STEP_UP_STATE_PREFIX } from '../../stepup/stepUpPending'
import { spacing } from '../../theme/tokens'
import { startAgainTarget, takeCarriedNext } from '../../utils/carriedNext'
import { invalidateAccessTokenCache, onAccessTokenInvalidated } from '../../utils/getAccessToken'
import { getUserInfo } from '../../utils/getUserInfo'
import { rememberIdpLogout } from '../../utils/idpLogout'
import { landAfterSignIn } from '../../utils/landAfterSignIn'
import type { LoginFailureCause } from '../../utils/loginFailureCause'
import {
  CALLBACK_NO_ANSWER,
  CALLBACK_NO_STRATEGY,
  CALLBACK_STATE_MISMATCH,
  CALLBACK_UNUSABLE_ANSWER,
  callbackFailureOf,
  failureTitleOf,
  LOGIN_FAILURE_TITLE,
  loginFailureCauseOf,
  SESSION_NOT_STORED,
  strategiesFailureOf,
  STRATEGY_WITHOUT_PATH,
} from '../../utils/loginFailureCause'
import { signOut } from '../../utils/logout'
import { resolveNextPath } from '../../utils/nextPath'
import { hasValidSession } from '../../utils/portalSession'
import { isSignOutState } from '../../utils/providerSignOut'
import { clearSignedInNote, writeSignedInNote } from '../../utils/signedInNote'
import { clearSignedOut, wasSignedOut } from '../../utils/signedOutMark'
import { SignInTimedOut, useSlowAnswer } from '../../utils/signInLimit'
import { writeSignIn } from '../../utils/signInSession'
import { exchangeAuthorizationCode } from '../../utils/socialExchange'
import { fetchStrategies, strategiesFailureFrom } from '../../utils/strategies'
import { strategyName } from '../../utils/strategyLabel'
import type { AuthModeType, AuthRequestType, AuthResponseType } from '../Login/Login.types'
import { peekSocialLoginState, startSocialSignIn, takeSocialLoginAttempt, takeSocialLoginState, takeSocialLoginVerifier } from '../Login/SocialLogin/SocialLogin'
import StartSignInAgain from '../Login/StartSignInAgain'

import BusyTryAgain from './BusyTryAgain'
import ProviderSignOutReturn from './ProviderSignOutReturn'
import SignInResult from './SignInResult'

/*
 * What the failed callback offers. A restart's link IS the remedy.
 *
 * A policy refusal offers no way back that reads as a retry, but it must not be a dead end either, and
 * "back to login" alone would be wrong: with the identity provider's session still alive the next
 * sign-in returns silently as the same refused person. So it offers one neutral action, Sign out, which
 * ends that session (utils/logout.signOut) so a different person can sign in.
 */
const callbackExtra = (
  failure: LoginFailureCause | null,
  labels: { back: string; signOut: string },
  onSignOut: () => void,
) => {
  if (failure?.action === 'restart') { return <StartSignInAgain button to={startAgainTarget()} /> }
  // A blocked account is refused like a policy refusal: no retry and no other sign-in method, only Sign out.
  if (failure?.action === 'policy-refused' || failure?.reason === 'AccountBlocked') { return <Button onClick={onSignOut} type='primary'>{labels.signOut}</Button> }
  return <Link to='/login'>{labels.back}</Link>
}

/** The failures whose whole message is the page: a red toast beside them would read as blame for something that is only the next step. */
const PAGE_SAYS_IT: ReadonlySet<LoginFailureCause['action']> = new Set(['busy', 'method-not-allowed', 'restart', 'second-factor'])

/**
 * The one strategy a return that this browser did not start can begin a fresh sign-in with: exactly one of
 * the returned `kind`, carrying an authorization address. Two of a kind leave the choice to the person,
 * and none leaves nothing to start. The address is what /strategies served, never the page's own.
 */
const strategyToRestart = (methods: AuthModeType[] | undefined, kind: string | null): AuthModeType | null => {
  const ofKind = (methods ?? []).filter((el) => el.kind === kind)
  return ofKind.length === 1 && ofKind[0].extensions?.authCodeURL ? ofKind[0] : null
}

/** The strategy a callback belongs to: its kind, and a redirect URL on the protocol this page was served over. */
const selectCallbackMethod = (methods: AuthModeType[] | undefined, kind: string | null): AuthModeType | undefined => methods
  ?.find((el) => (el.kind === kind) && el.extensions?.redirectURL && (el.extensions.redirectURL.indexOf(window.location.protocol) > -1))

/** Whether an accepted exchange brought a session: everything after it stands on the token. */
const holdsSession = (answer: unknown): answer is AuthResponseType => {
  const token = (answer as { accessToken?: unknown } | null)?.accessToken
  return typeof token === 'string' && token !== ''
}

const SocialAuthCallback = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { catchError } = useCatchError()

  const [searchParams] = useSearchParams()
  const [showError, setShowError] = useState<boolean>(false)
  /*
   * Why the round trip failed: from authn's answer to the exchange, or from the IdP's `?error=`
   * when the callback carried no code, or from this page's own refusal of a callback it will not
   * exchange (a state mismatch, no matching strategy). Null covers only /strategies itself failing,
   * so the Result below keeps its generic subtitle for that rather than inventing a cause.
   */
  const [failure, setFailure] = useState<LoginFailureCause | null>(null)
  // A link that would have replaced a session that is still open: nothing was started and nothing changed.
  const [sessionKept, setSessionKept] = useState(false)
  const openName = getUserInfo().displayName || getUserInfo().username || null

  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const kind = searchParams.get('kind')
  const idpError = searchParams.get('error')
  // Compared with one fixed word in callbackFailureOf, never shown.
  const idpDescription = searchParams.get('error_description')
  // An empty `?code=` is no code: there is nothing to exchange, and sending it would only earn
  // authn's MissingAuthorizationCode for a fault that is not the install's.
  const hasCode = code !== null && code !== ''
  /*
   * Nothing at all from the provider — no code, no error, no state — is nobody's failed sign-in: the address was opened, not returned to
   * (the button after setting a password through the link in an account e-mail, a bookmark). An error, or a state with no code (a real
   * trip that came back empty), is a callback and keeps the page below.
   */
  const bare = !hasCode && (idpError === null || idpError === '') && (state === null || state === '')
  const nextParam = searchParams.get('next')
  /*
   * Set once this callback's fate is decided — exchanged, or refused below. The main effect below
   * re-runs whenever its dependencies change — a /strategies refetch that returns a changed list is
   * enough — and the state and verifier it reads are SPENT on the first run: a second run would find
   * no state, take the unvalidated branch, and exchange a code this page had just refused for a
   * state mismatch. One callback, one decision.
   */
  const decided = useRef(false)
  const exchangedMethod = useRef<AuthModeType | null>(null)
  // This return answers the SECOND round of a sign-in that asked for a second factor: refused again, it is not "one more step" twice.
  const secondRoundReturn = useRef(false)
  // The return is from the REPEAT of the second round: a second factor asked for yet again is then the end of the road, not one more step.
  const secondRoundRepeated = useRef(false)

  /*
   * The code leaves the address BEFORE anything else happens: it stays neither in the history nor in a
   * referrer. This page has already read it (the router's search params hold it for this render).
   */
  useEffect(() => {
    if (!hasCode) { return }
    const rest = new URLSearchParams(window.location.search)
    rest.delete('code')
    const query = rest.toString()
    window.history.replaceState(window.history.state, '', `${window.location.pathname}${query === '' ? '' : `?${query}`}${window.location.hash}`)
  }, [hasCode])

  // The bare address goes to the sign-in page, replacing this one so Back does not come back here, with a `next` that the sanitizer accepts. Nothing stored is spent: no attempt of this browser ended here.
  useEffect(() => {
    if (!bare) { return }
    const resume = resolveNextPath(nextParam)
    void navigate(resume === '/' ? '/login' : `/login?next=${encodeURIComponent(resume)}`, { replace: true })
  }, [bare, navigate, nextParam])

  /*
   * A callback with no `?code=` — the IdP sent back `?error=` (a cancelled consent, a refused
   * request), or the page was opened directly. It used to sit on "Authentication in progress..."
   * forever: the exchange below runs only with a code, so nothing ever failed, and nothing moved
   * the page off its spinner.
   *
   * Classified from `error` alone. `error_description` is NOT read: it is free text from the URL,
   * and any link can write it — see callbackFailureOf.
   *
   * No notification, unlike the exchange path. The <Result> is the whole message, and an
   * error-styled toast reads as blame for what is most often the person pressing Cancel.
   *
   * The stored state and verifier are spent HERE, independent of /strategies: this attempt is over
   * whatever that query does, and a state or verifier left behind would stay valid for a later
   * callback that is not this one (#583).
   */
  useEffect(() => {
    if (hasCode) { return }
    if (bare) { return }
    // The trip this answer ends: the second round of a sign-in is told from the sign-in itself by what was recorded when it started.
    const { secondRound } = takeSocialLoginAttempt()
    takeSocialLoginVerifier()
    setFailure(callbackFailureOf(idpError, { description: idpDescription, trip: secondRound ? 'second-round' : 'sign-in' }))
    setShowError(true)
  }, [bare, hasCode, idpDescription, idpError])

  const { config } = useConfigContext()

  const authUrl = `${config!.api.AUTHN_API_BASE_URL}/strategies`

  const {
    data: methods,
    error: isMethodsError,
    isSuccess: isMethodSuccess,
  } = useQuery({
    // Shared with Login.tsx under the same key — see utils/strategies.ts.
    queryFn: () => fetchStrategies(authUrl),
    queryKey: ['methods', authUrl],
  })

  const {
    isError: isSocialAuthError,
    mutateAsync: socialsAuthentication,
  } = useMutation({
    mutationFn: async (body: AuthRequestType) => {
      /*
       * The name is ENCODED. It is a Kubernetes object name from /strategies, so today it is DNS-safe —
       * but it went into the query raw, and a name carrying `&`, `#`, `?`, `%` or `/` would have cut
       * or reshaped the request: `a&b` asks authn for config `a`. Nothing here should depend on what
       * names happen to look like.
       */
      /*
       * LIMITED, and NEVER retried. The call and the body read both sit inside the limit: an authn that takes the
       * connection and never answers used to leave this page on its spinner for as long as the browser waited.
       * A code can be redeemed ONCE, so a call that was aborted may well have spent it; repeating it here would
       * only fail, and which attempt to make next is the person's to choose. Without an answer in time the page
       * shows the restart it has for an unfinished sign-in, whose link starts again from the login page.
       */
      let answer: { ok: boolean; parsed: unknown; retryAfter: number | undefined; status: number }
      try {
        // One call for every caller that holds a code (utils/socialExchange.ts): limited, read once, never retried.
        answer = await exchangeAuthorizationCode(config!.api.AUTHN_API_BASE_URL, body)
      } catch (thrown) {
        // Only the limit is the no-answer case here; any other rejection keeps the path it always had.
        if (thrown instanceof SignInTimedOut) { setFailure(CALLBACK_NO_ANSWER) }
        throw thrown
      }
      const { ok, parsed, retryAfter, status } = answer

      if (ok) {
        if (!holdsSession(parsed)) {
          setFailure(CALLBACK_UNUSABLE_ANSWER)
          throw new Error('social login answered without a session')
        }
        return parsed
      }

      /*
       * `redirect`, not `password`: nobody typed anything to get here. That argument is what stops
       * an unrecognised 4xx — including every cause authn adds after this file — from telling the
       * person to check credentials on a page that has no password field.
       */
      const classified = loginFailureCauseOf(status, parsed, 'redirect', { retryAfter })
      /*
       * A second factor asked for AGAIN, right after the FIRST second round, is one more step, once: the person may just have set up a code app,
       * which that round cannot count as a proof, and the page cannot know it, so it says only what to do with the next code. The Continue goes
       * to the same address, marked as the repeat. Asked for yet again after THAT, the sign-in service did not report a second factor: the person is
       * told to try once more and then to ask the administrator; the way on is to start the sign-in again. Never a word about the account.
       */
      let cause: LoginFailureCause = classified
      if (classified.reason === 'SecondFactorRequired' && secondRoundReturn.current) {
        cause = secondRoundRepeated.current
          ? { action: 'restart', reason: classified.reason, text: t('app.auth.second-factor.refused-code-once') }
          : { action: 'second-factor', reason: classified.reason, text: t('app.auth.second-factor.after-set-up') }
      }
      setFailure(cause)
      /*
       * The notification says what the <Result> says: its title, then the classified text with
       * authn's cause appended for support. Passing `description` keeps useCatchError's status-based
       * defaults out of it — they appended "Please check your input or permissions." to every 4xx
       * here, and replaced a 500's text with "The server hit an unexpected error".
       *
       * NOT for a restart. A restart is an attempt that did not finish — a spent code, a lost
       * verifier, a stale ID token — and the <Result> with its "Start the sign-in again" link is the
       * whole message. A red error toast beside it reads as blame, and the callback's own restarts
       * (no code, a state mismatch) never raised one; this path now matches them.
       */
      // A blocked account is the page's whole message too: its card says it once, with only Sign out beside it.
      if (!PAGE_SAYS_IT.has(cause.action) && cause.reason !== 'AccountBlocked') {
        catchError({
          description: cause.text,
          message: failureTitleOf(cause),
          status,
        }, 'notification')
      }

      /*
       * THROW, so react-query marks the mutation as failed and `isSocialAuthError` becomes true.
       *
       * This branch used to fall off the end and return undefined, which react-query reads as a
       * SUCCESSFUL mutation. `isSocialAuthError` therefore stayed false, `showError` was only ever
       * set by the /strategies query failing, and a refused code left this page on
       * "Authentication in progress..." indefinitely — the spinner below is the component's
       * default state and nothing moved it. The only trace was a notification that dismisses
       * itself, so the end state of a failed sign-in was a page that looked like it was still
       * working. The <Result> was unreachable on this path.
       *
       * The message is for a developer reading the console; everything the person sees comes from
       * `failure` above.
       */
      throw new Error(`social login failed (${status}${cause.reason === null ? '' : `: ${cause.reason}`})`)
    },
  })

  useEffect(() => {
    const socialAuth = async (code: string, methodData: AuthModeType, codeVerifier: string | null, saysWhoIsSignedIn: boolean) => {
      const request: AuthRequestType = {
        code,
        name: methodData.name,
        url: methodData.path,
        ...(codeVerifier === null ? {} : { codeVerifier }),
      }
      /*
       * mutateAsync REJECTS when the exchange fails (see mutationFn). The rejection is deliberately
       * swallowed here: react-query has already recorded it, `isSocialAuthError` drives the error
       * view, and the person has been told in the <Result> (and, unless it is a restart, in the
       * notification). Letting it
       * escape would only produce an unhandled rejection in the console.
       */
      const userData = await socialsAuthentication(request).catch(() => undefined)

      if (userData) {
        // A sign-in this page began by itself (the provider's own session answered) is a renewal of the session, not the person signing in again.
        const anotherPerson = writeSignIn(userData, { renewal: saysWhoIsSignedIn })
        clearSignedOut()
        // After a sign-in this page began by itself, the portal says whose session it opened (components/Shell/SignedInNote).
        if (saysWhoIsSignedIn) {
          writeSignedInNote({ name: userData.user?.displayName || userData.user?.username || null })
        } else {
          clearSignedInNote()
        }
        // What logout needs to end the provider's session too (utils/logout.ts).
        rememberIdpLogout(methodData.extensions, methodData.name)
        // Uphold the invariant that a K_user write drops the module-level token cache so the next
        // fetch reads the fresh token (mirrors SessionResumeModal / getAccessToken's contract).
        invalidateAccessTokenCache()
        // If this OIDC round-trip was a mid-session re-auth (the SessionResume modal stashed the
        // pre-expiry route), land the user back where they were; otherwise home. Consume-once +
        // open-redirect-sanitized.
        const stashedNext = takeCarriedNext(userData.user?.username)
        // The last line: for another person this is a full load, which ends the page.
        landAfterSignIn(resolveNextPath(stashedNext), anotherPerson, (to) => { void navigate(to) })
      }
    }

    if (hasCode && !decided.current && !isSocialAuthError && isMethodSuccess) {
      decided.current = true
      const methodData = selectCallbackMethod(methods, kind)
      // The very strategy the code is exchanged with: a refused sign-in's Sign out must end ITS provider.
      exchangedMethod.current = methodData ?? null

      // Require a recorded state that matches the returned one (see the refusal below).
      // This used to key off `authCodeURL.indexOf('&state=')` — a substring search of authn's URL —
      // which answers a different question: whether authn's URL mentioned state, not whether the
      // portal issued one. Those came apart in both directions. authn now always sends a state, so
      // the search always matched and the unvalidated branch was dead; and had authn stopped sending
      // one, the search would have stopped matching even though SocialLogin still sent its own,
      // skipping the check on a flow that had one to check.
      // Takes the state AND consumes it (#583) — see takeSocialLoginState. One login, one state.
      /*
       * Two things a return that is not this browser's must leave untouched, so nothing below spends or
       * replaces them. A SECOND VERIFICATION waiting in another tab keeps its state in the same place, under
       * its own prefix: a foreign return does not overwrite or spend it, and gets the message. And a session
       * that is still valid is never replaced: a mailed link could otherwise swap the person's account in
       * the middle of their work, so nothing is started and a short page says so.
       */
      const recorded = peekSocialLoginState()
      const foreign = recorded === null || state !== recorded
      let hold: 'pending-verification' | 'session' | null = null
      if (foreign && recorded?.startsWith(STEP_UP_STATE_PREFIX)) {
        hold = 'pending-verification'
      } else if (foreign && hasValidSession()) {
        hold = 'session'
      }
      if (hold === 'pending-verification') {
        setFailure(CALLBACK_STATE_MISMATCH)
        setShowError(true)
      } else if (hold === 'session') {
        setSessionKept(true)
      } else {
        const { automatic: startedByThisPage, secondRound, secondRoundAgain, state: sentState } = takeSocialLoginAttempt()
        secondRoundReturn.current = secondRound
        secondRoundRepeated.current = secondRoundAgain
        /*
         * Taken HERE, beside the state, and on every path — including the mismatch path below that
         * never reaches the exchange. One login, one verifier: a verifier left behind stays valid and
         * would be presented by a later callback that is not the one it was issued for. Spending both
         * together is what keeps "did we send a state" and "did we send a challenge" answering about
         * the same flow.
         */
        const sentVerifier = takeSocialLoginVerifier()
        /*
         * Neither refusal below exchanges the code, and both used to stop here silently — the page
         * stayed on its spinner forever. See CALLBACK_STATE_MISMATCH and CALLBACK_NO_STRATEGY.
         *
         * The state mismatch gets no notification, like the code-less callback: nobody did anything
         * wrong, and the <Result> says all there is. The missing strategy does, because it carries a
         * cause an administrator needs to see.
         */
        /*
         * The code is exchanged ONLY when a state was recorded by this browser AND the returned
         * `state` equals it. Anything else is refused as a state mismatch: nothing recorded (a
         * reload, back-navigation, or a second tab after the first run spent the take-once keys), no
         * `state` parameter, or a different one. SocialLogin records a state for every strategy kind
         * before redirecting, so a callback without a recorded, matching state is not one this
         * browser started.
         */
        if (sentState === null || state !== sentState) {
          /*
           * The code is NOT used, whatever follows. What follows is a fresh, ordinary sign-in with its own
           * state and verifier, started ONCE: a person who set or reset a password through the link in an email
           * lands here from a tab that never started a sign-in, and their session at the provider already
           * exists, so the fresh one finishes without typing. Not when this return is itself the answer to
           * such an attempt (a second mismatch is the message), not right after a sign-out, not for an
           * `error` from the provider, and only when exactly one strategy of this kind can be started.
           */
          const restart = idpError === null && !startedByThisPage && !wasSignedOut() && window.top === window.self ? strategyToRestart(methods, kind) : null
          if (restart === null) {
            setFailure(CALLBACK_STATE_MISMATCH)
            setShowError(true)
          } else {
            void startSocialSignIn({ address: restart.extensions!.authCodeURL, authnBase: config!.api.AUTHN_API_BASE_URL, automatic: true, kind: restart.kind })
              .then((started) => {
                if (!started) {
                  setFailure(CALLBACK_STATE_MISMATCH)
                  setShowError(true)
                }
              })
              .catch(() => {
                setFailure(CALLBACK_STATE_MISMATCH)
                setShowError(true)
              })
          }
        } else if (!methodData) {
          setFailure(CALLBACK_NO_STRATEGY)
          catchError({
            description: CALLBACK_NO_STRATEGY.text,
            // No `status`: there was no HTTP failure to report, and inventing one would mislabel it.
            message: LOGIN_FAILURE_TITLE[CALLBACK_NO_STRATEGY.action],
          }, 'notification')
          setShowError(true)
        } else if (!methodData.path) {
          // There is no address to exchange the code at, so it is not sent anywhere.
          setFailure(STRATEGY_WITHOUT_PATH)
          setShowError(true)
        } else {
          // The browser would not keep the sign-in (its storage is full, or closed to this site): the page says so instead of waiting on.
          void socialAuth(code, methodData, sentVerifier, startedByThisPage).catch(() => {
            setFailure(SESSION_NOT_STORED)
            setShowError(true)
          })
        }
      }
    }

    /*
     * /strategies could not be read, on a callback that carries a code. This used to show only the
     * generic "There seems to be an authentication problem using this method", and it left the
     * stored state and verifier behind: the branch above that spends them runs only on success.
     * This attempt is over either way, so they are spent here too — one login, one state (#583) —
     * and the failure is classified: a gateway's 502/503/504 or an unreachable authn is a restart
     * worth trying again in a moment; anything else is the install's (see strategiesFailureOf).
     * A code-less callback already has its classified failure from the effect above.
     */
    if (hasCode && !decided.current && isMethodsError) {
      decided.current = true
      takeSocialLoginState()
      takeSocialLoginVerifier()
      const cause = strategiesFailureOf(strategiesFailureFrom(isMethodsError), 'callback')
      setFailure(cause)
      if (cause.action !== 'restart') {
        catchError({
          description: cause.text,
          message: failureTitleOf(cause),
        }, 'notification')
      }
    }

    if (isMethodsError || isSocialAuthError) {
      setShowError(true)
    }
  }, [catchError, code, config, hasCode, idpError, methods, isSocialAuthError, isMethodsError, isMethodSuccess, navigate, socialsAuthentication, state, kind])

  // The callback waits on /strategies and on authn's exchange: after a few seconds it says so, and goes on waiting.
  const slow = useSlowAnswer(!showError)

  if (sessionKept) {
    return (
      <SignInResult
        actions={<Button href='/' onClick={(event) => { event.preventDefault(); void navigate('/') }} type='primary'>{t('app.auth.callback.session-open.back')}</Button>}
        icon='user-check'
        kind='info'
        subTitle={t('app.auth.callback.session-open.text')}
        title={t('app.auth.callback.session-open.title', { hasName: openName === null ? 'no' : 'yes', name: openName ?? '' })}
      />
    )
  }

  // The refused sign-in stored nothing, so say which provider this was before leaving through it.
  const leaveRefusedSignIn = () => {
    rememberIdpLogout(exchangedMethod.current?.extensions, exchangedMethod.current?.name)
    void signOut('/login')
  }

  // The sign-in outcomes with a page of their own (the tile, the title, one sentence, the way on).
  if (showError && failure !== null) {
    // A blocked account: the same frame as the others, with its one way on, Sign out. Nothing here retries.
    if (failure.reason === 'AccountBlocked') {
      return (
        <SignInResult
          actions={callbackExtra(failure, { back: t('app.auth.callback.return-to-login'), signOut: t('app.auth.callback.sign-out') }, leaveRefusedSignIn)}
          icon='user-lock'
          kind='warning'
          subTitle={failure.text}
          title={failureTitleOf(failure)}
        />
      )
    }
    /*
     * The service was busy. The code of this return is not sent again (after a SignerTimeout it is used up), so the sign-in starts from the
     * beginning, at the strategy's own first address, with a state and a verifier of its own. The page the person wanted stays where it was
     * stored: only a sign-in that finishes takes it. With no address to start at, the sign-in page is the beginning.
     */
    if (failure.action === 'busy') {
      const method = exchangedMethod.current
      const address = method?.extensions?.authCodeURL
      return (
        <SignInResult
          actions={(
            <BusyTryAgain
              onTryAgain={() => {
                if (!method || !address) {
                  void navigate(startAgainTarget())
                  return
                }
                void startSocialSignIn({ address, authnBase: config!.api.AUTHN_API_BASE_URL, kind: method.kind })
                  .then((started) => { if (!started) { setFailure(CALLBACK_STATE_MISMATCH) } })
              }}
              retryAt={failure.retryAt}
            />
          )}
          icon='clock-rotate-left'
          kind='warning'
          subTitle={failure.text}
          title={failureTitleOf(failure)}
        />
      )
    }
    const second = exchangedMethod.current?.extensions?.secondFactorAuthCodeURL
    if (failure.action === 'second-factor' && second && exchangedMethod.current) {
      const method = exchangedMethod.current
      return (
        <SignInResult
          actions={(
            <Button
              onClick={() => {
                void startSocialSignIn({ address: second, authnBase: config!.api.AUTHN_API_BASE_URL, kind: method.kind, ...(secondRoundReturn.current ? { repeat: true } : {}), secondRound: true })
                  .then((started) => { if (!started) { setFailure(CALLBACK_STATE_MISMATCH) } })
              }}
              type='primary'
            >
              {t('app.auth.second-factor.continue')}
            </Button>
          )}
          icon='mobile-screen-button'
          kind='info'
          subTitle={failure.text}
          title={failureTitleOf(failure)}
        />
      )
    }
    if (failure.action === 'method-not-allowed') {
      const offered = (methods ?? []).filter((el) => el.extensions?.secondFactorAuthCodeURL && el.extensions.authCodeURL)
      const names = offered.map((el) => strategyName(el.graphics))
      return (
        <SignInResult
          actions={offered.length === 0
            ? <Button href='/login' onClick={(event) => { event.preventDefault(); void navigate('/login') }} type='primary'>{t('app.auth.callback.return-to-login')}</Button>
            : offered.map((el, index) => (
              <Button
                key={`${el.kind}-${el.name}`}
                onClick={() => { void startSocialSignIn({ address: el.extensions!.authCodeURL, authnBase: config!.api.AUTHN_API_BASE_URL, kind: el.kind }) }}
                type={offered.length === 1 ? 'primary' : 'default'}
              >
                {t('app.auth.method-not-allowed.sign-in-with', { name: names[index] })}
              </Button>
            ))}
          icon='key'
          kind='warning'
          subTitle={offered.length === 0 ? failure.text : t('app.auth.method-not-allowed.with', { names: names.join(` ${t('app.auth.method-not-allowed.or')} `) })}
          title={failureTitleOf(failure)}
        />
      )
    }
    if (failure.action === 'restart' || failure.action === 'second-factor') {
      return (
        <SignInResult
          actions={<StartSignInAgain button to={startAgainTarget()} />}
          icon={failure.reason === 'SecondFactorRequired' ? 'clock-rotate-left' : 'link-slash'}
          kind='warning'
          subTitle={failure.action === 'second-factor' ? t('app.auth.second-factor.refused-code-once') : failure.text}
          title={failure.title ?? LOGIN_FAILURE_TITLE.restart}
        />
      )
    }
  }

  return (
    showError
      ? (
        <Result
          /*
           * On `restart` the link IS the remedy, so it says so. Labelling it "Return to the Login
           * page" would describe the navigation rather than the action, and this is the one failure
           * on this page where the person can finish the job themselves.
           */
          extra={callbackExtra(failure, { back: t('app.auth.callback.return-to-login'), signOut: t('app.auth.callback.sign-out') }, leaveRefusedSignIn)}
          status={failure?.action === 'escalate' ? 'error' : 'warning'}
          /*
           * Every failure path now sets `failure` before `showError`. The generic fallback stays only
           * so the page can never render an empty subtitle if a future path forgets to.
           */
          subTitle={failure?.text ?? t('app.auth.callback.generic-problem')}
          title={failure === null ? t('app.auth.login-failure.title.retype') : failureTitleOf(failure)}
        />
      )
      : (
        <Space
          direction='vertical'
          size='large'
          style={{ alignItems: 'center', height: '100vh', justifyContent: 'center', width: '100%' }}
        >
          <Spin indicator={<FontAwesomeIcon icon={['fas', 'spinner'] as IconProp} spin />} size='large' />
          <Typography.Text>{t('app.auth.callback.in-progress')}</Typography.Text>
          {slow && <Typography.Text role='status' type='secondary'>{t('app.auth.login.slow')}</Typography.Text>}
        </Space>
      )
  )
}

/**
 * A callback that comes back from a STEP-UP trip, not from a sign-in: its `state` carries the step-up prefix
 * (stepup/stepUpPending.ts). It exchanges nothing for a session and never touches `K_user`: the credential it
 * obtains is held in memory for the gated write, and the page the person was on is reopened (stepup/stepUpFlow.ts).
 * The return's outcome, good or not, is shown there, never here.
 */
const StepUpReturnPage = () => {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const [searchParams] = useSearchParams()
  const { config } = useConfigContext()
  // One return, one decision: the saved trip is spent on the first run, so a second would find none.
  const started = useRef(false)

  useEffect(() => {
    if (started.current) { return }
    started.current = true
    dropOnSessionChange(onAccessTokenInvalidated)
    void (async () => {
      const result = await handleStepUpReturn(
        { code: searchParams.get('code'), error: searchParams.get('error'), state: searchParams.get('state') },
        config?.api.AUTHN_API_BASE_URL ?? '',
      )
      announceStepUpReturn(result)
      void navigate(result.returnTo, { replace: true })
    })().catch(() => { void navigate('/', { replace: true }) })
  }, [config, navigate, searchParams])

  return (
    <Space direction='vertical' size='large' style={{ alignItems: 'center', height: '100vh', justifyContent: 'center', width: '100%' }}>
      <Spin indicator={<FontAwesomeIcon icon={['fas', 'spinner'] as IconProp} spin />} size='large' />
      <Typography.Text>{t('app.auth.callback.in-progress')}</Typography.Text>
    </Space>
  )
}

/** The opener of this window, when it is a window of this same origin; null otherwise (a cross-origin opener cannot be read). */
const sameOriginOpener = (): Window | null => {
  try {
    const opener = window.opener as Window | null
    return opener && opener.location.origin === window.location.origin ? opener : null
  } catch {
    return null
  }
}

/**
 * A code step finished in a POPUP the portal opened (the step-up verification, or the session dialog's sign-in): hand the code to the portal
 * window and close. This page never exchanges the code (the verifier is in the opener's memory), and posts to this exact origin, never `*`.
 * A window that was named for it but lost its opener says so instead of loading the portal inside itself.
 */
const PopupReturn = ({ opener, orphanKey, type }: { opener: Window | null; orphanKey: 'app.shell.session-resume.window.orphan' | 'app.stepup.dialog.orphan'; type: typeof STEP_UP_MESSAGE | typeof RESUME_MESSAGE }) => {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current || opener === null) { return }
    sent.current = true
    const code = searchParams.get('code')
    const message: StepUpMessage | ResumeMessage = {
      state: searchParams.get('state') ?? '',
      type,
      ...(code ? { code } : { error: searchParams.get('error') ?? 'no-code' }),
    }
    opener.postMessage(message, window.location.origin)
    window.close()
  }, [opener, searchParams, type])

  return (
    <Space direction='vertical' size='large' style={{ alignItems: 'center', height: '100vh', justifyContent: 'center', padding: spacing.lg, width: '100%' }}>
      <Typography.Text>{opener === null ? t(orphanKey) : t('app.auth.callback.in-progress')}</Typography.Text>
    </Space>
  )
}

const Auth = () => {
  const [searchParams] = useSearchParams()
  // The return of the sign-out trip through the provider: it finishes that trip and signs nobody in.
  if (isSignOutState(searchParams.get('state'))) { return <ProviderSignOutReturn /> }
  // The session dialog's sign-in window: it forwards the code to the portal window that opened it. A tab that carries this state without that
  // window (a copied link, a reload after the window lost its opener) is an ordinary return, which refuses a state this browser did not record.
  if (isResumeState(searchParams.get('state'))) {
    const resumeOpener = sameOriginOpener()
    return resumeOpener !== null || window.name === RESUME_WINDOW_NAME ? <PopupReturn opener={resumeOpener} orphanKey='app.shell.session-resume.window.orphan' type={RESUME_MESSAGE} /> : <SocialAuthCallback />
  }
  if (!isStepUpState(searchParams.get('state'))) { return <SocialAuthCallback /> }
  // Opened by the portal for the code step, with the portal window still there: that window finishes it.
  // A tab that made its own redirect trip with this state is that trip's return, whoever opened the tab.
  const opener = sameOriginOpener()
  if (!isRedirectTripState(searchParams.get('state')) && (opener !== null || window.name === STEP_UP_POPUP_NAME)) { return <PopupReturn opener={opener} orphanKey='app.stepup.dialog.orphan' type={STEP_UP_MESSAGE} /> }
  return <StepUpReturnPage />
}

export default Auth
