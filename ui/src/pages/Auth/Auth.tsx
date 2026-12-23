import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { useMutation, useQuery } from '@tanstack/react-query'
import { Button, Result, Space, Spin, Typography } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'

import { useConfigContext } from '../../context/ConfigContext'
import useCatchError from '../../hooks/useCatchError'
import { useTranslation } from '../../i18n'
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
  callbackFailureOf,
  LOGIN_FAILURE_TITLE,
  loginFailureCauseOf,
  strategiesFailureOf,
} from '../../utils/loginFailureCause'
import { signOut } from '../../utils/logout'
import { resolveNextPath } from '../../utils/nextPath'
import { hasValidSession } from '../../utils/portalSession'
import { clearSignedInNote, writeSignedInNote } from '../../utils/signedInNote'
import { clearSignedOut, wasSignedOut } from '../../utils/signedOutMark'
import { SignInTimedOut, useSlowAnswer, withLimit } from '../../utils/signInLimit'
import { writeSignIn } from '../../utils/signInSession'
import { fetchStrategies, strategiesFailureFrom } from '../../utils/strategies'
import { strategyLabel } from '../../utils/strategyLabel'
import type { AuthModeType, AuthRequestType, AuthResponseType } from '../Login/Login.types'
import { peekSocialLoginState, startSocialSignIn, takeSocialLoginAttempt, takeSocialLoginState, takeSocialLoginVerifier } from '../Login/SocialLogin/SocialLogin'
import StartSignInAgain from '../Login/StartSignInAgain'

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
const PAGE_SAYS_IT: ReadonlySet<LoginFailureCause['action']> = new Set(['method-not-allowed', 'restart', 'second-factor'])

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
    // The trip this answer ends: the second round of a sign-in is told from the sign-in itself by what was recorded when it started.
    const { secondRound } = takeSocialLoginAttempt()
    takeSocialLoginVerifier()
    setFailure(callbackFailureOf(idpError, { description: idpDescription, trip: secondRound ? 'second-round' : 'sign-in' }))
    setShowError(true)
  }, [hasCode, idpDescription, idpError])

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
      let answer: { ok: boolean; parsed: unknown; status: number }
      try {
        answer = await withLimit(async (signal) => {
          const response = await fetch(`${config!.api.AUTHN_API_BASE_URL}${body.url}?name=${encodeURIComponent(body.name)}`, {
            headers: {
              'X-Auth-Code': body.code,
              /*
               * Sent IFF the authorization request carried a challenge — SocialLogin stashes the
               * verifier only in that case. authn forwards this to the token endpoint as
               * `code_verifier`; it holds nothing itself, which is why the verifier has to make the
               * round trip through the browser that started the flow. That is also the whole protection:
               * a code intercepted from the redirect is useless without a verifier that never left this
               * browser, and authn WILL redeem any code posted to it with its own client secret.
               */
              ...(body.codeVerifier === undefined ? {} : { 'X-Code-Verifier': body.codeVerifier }),
            },
            method: 'GET',
            signal,
          })

          /*
           * Read the body ONCE, as `unknown`, and only then decide what it is. It used to be parsed as
           * AuthResponseType unconditionally — a cast that is a lie on the failure path, where authn
           * sends a Kubernetes Status, not a token — and the failure branch then ignored it entirely
           * and printed `Login error (${status}: ${statusText})`. That is verbatim the defect
           * loginFailureCause exists to remove, left in place on this path because before authn 0.35.0
           * these routes answered 417/500 with no cause and there was nothing to classify.
           *
           * `.catch(() => null)` because a proxy between us and authn may answer with something that is
           * not JSON at all; the classifier takes `unknown` and never throws, so a failed parse still
           * produces the right advice from the status code.
           */
          const parsed: unknown = await response.json().catch(() => null)
          return { ok: response.ok, parsed, status: response.status }
        })
      } catch (thrown) {
        // Only the limit is the no-answer case here; any other rejection keeps the path it always had.
        if (thrown instanceof SignInTimedOut) { setFailure(CALLBACK_NO_ANSWER) }
        throw thrown
      }
      const { ok, parsed, status } = answer

      if (ok) {
        return parsed as AuthResponseType
      }

      /*
       * `redirect`, not `password`: nobody typed anything to get here. That argument is what stops
       * an unrecognised 4xx — including every cause authn adds after this file — from telling the
       * person to check credentials on a page that has no password field.
       */
      const classified = loginFailureCauseOf(status, parsed, 'redirect')
      /*
       * A second factor asked for AGAIN, right after the second round, is not one more step a second time: the sign-in service did not report
       * a second factor, so the person is told to try once more and then to ask the administrator; the way on is to start the sign-in again. Never a word about the account.
       */
      const cause: LoginFailureCause = classified.reason === 'SecondFactorRequired' && secondRoundReturn.current
        ? { action: 'restart', reason: classified.reason, text: t('app.auth.second-factor.refused-code-once') }
        : classified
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
          message: LOGIN_FAILURE_TITLE[cause.action],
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
        const anotherPerson = writeSignIn(userData)
        clearSignedOut()
        // After a sign-in this page began by itself, the portal says whose session it opened (components/Shell/SignedInNote).
        if (saysWhoIsSignedIn) {
          writeSignedInNote({ name: userData.user?.displayName || userData.user?.username || null })
        } else {
          clearSignedInNote()
        }
        // What logout needs to end the provider's session too (utils/logout.ts).
        rememberIdpLogout(methodData.extensions)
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
        const { automatic: startedByThisPage, secondRound, state: sentState } = takeSocialLoginAttempt()
        secondRoundReturn.current = secondRound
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
          }
        } else if (!methodData) {
          setFailure(CALLBACK_NO_STRATEGY)
          catchError({
            description: CALLBACK_NO_STRATEGY.text,
            // No `status`: there was no HTTP failure to report, and inventing one would mislabel it.
            message: LOGIN_FAILURE_TITLE[CALLBACK_NO_STRATEGY.action],
          }, 'notification')
          setShowError(true)
        } else {
          void socialAuth(code, methodData, sentVerifier, startedByThisPage)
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
          message: LOGIN_FAILURE_TITLE[cause.action],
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
    rememberIdpLogout(exchangedMethod.current?.extensions)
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
          title={LOGIN_FAILURE_TITLE[failure.action]}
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
                void startSocialSignIn({ address: second, authnBase: config!.api.AUTHN_API_BASE_URL, kind: method.kind, secondRound: true })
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
          title={LOGIN_FAILURE_TITLE[failure.action]}
        />
      )
    }
    if (failure.action === 'method-not-allowed') {
      const offered = (methods ?? []).filter((el) => el.extensions?.secondFactorAuthCodeURL && el.extensions.authCodeURL)
      const names = offered.map((el) => strategyLabel(el.graphics))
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
          title={LOGIN_FAILURE_TITLE[failure.action]}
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
          title={LOGIN_FAILURE_TITLE.restart}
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
          title={failure === null ? t('app.auth.login-failure.title.retype') : LOGIN_FAILURE_TITLE[failure.action]}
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
    })()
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
 * The step-up code step finished in a POPUP the portal opened: hand the code to the portal window and close. This
 * page never exchanges the code (the verifier is in the opener's memory), and posts to this exact origin, never `*`.
 * A window that was named for it but lost its opener says so instead of loading the portal inside itself.
 */
const StepUpPopupReturn = ({ opener }: { opener: Window | null }) => {
  const { t } = useTranslation()
  const [searchParams] = useSearchParams()
  const sent = useRef(false)

  useEffect(() => {
    if (sent.current || opener === null) { return }
    sent.current = true
    const code = searchParams.get('code')
    const message: StepUpMessage = {
      state: searchParams.get('state') ?? '',
      type: STEP_UP_MESSAGE,
      ...(code ? { code } : { error: searchParams.get('error') ?? 'no-code' }),
    }
    opener.postMessage(message, window.location.origin)
    window.close()
  }, [opener, searchParams])

  return (
    <Space direction='vertical' size='large' style={{ alignItems: 'center', height: '100vh', justifyContent: 'center', padding: spacing.lg, width: '100%' }}>
      <Typography.Text>{opener === null ? t('app.stepup.dialog.orphan') : t('app.auth.callback.in-progress')}</Typography.Text>
    </Space>
  )
}

const Auth = () => {
  const [searchParams] = useSearchParams()
  if (!isStepUpState(searchParams.get('state'))) { return <SocialAuthCallback /> }
  // Opened by the portal for the code step, with the portal window still there: that window finishes it.
  // A tab that made its own redirect trip with this state is that trip's return, whoever opened the tab.
  const opener = sameOriginOpener()
  if (!isRedirectTripState(searchParams.get('state')) && (opener !== null || window.name === STEP_UP_POPUP_NAME)) { return <StepUpPopupReturn opener={opener} /> }
  return <StepUpReturnPage />
}

export default Auth
