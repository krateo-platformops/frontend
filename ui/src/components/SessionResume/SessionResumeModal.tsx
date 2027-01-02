/**
 * App-level "Session expired" modal — the in-place session-resume surface (Wave-1 session
 * honesty). Mounted ONCE inside the Shell next to the global Drawer/Modal overlays and
 * opened via the `SESSION_RESUME_EVENT` window CustomEvent (utils/sessionResume), so any
 * fetch layer can raise it on a 401 without prop drilling; concurrent 401s coalesce into
 * this single modal.
 *
 * It reflects EVERY enabled authn strategy — the same set the Login page renders (shared via
 * pages/Login/AuthMethods) — not just basic:
 *   - `basic` / `ldap` → a credentials form that re-authenticates IN PLACE: Basic-auth GET to
 *     the strategy path, store the fresh login in `K_user`, invalidate the module-level token
 *     cache (utils/getAccessToken), settle the pending resume 'resumed', and invalidate ALL
 *     react-query queries so the 401-errored widget queries refetch with the fresh token and
 *     the page resumes exactly where it was — no navigation, no state loss.
 *   - social / OIDC → the branded redirect button (SocialLogin). An IdP round-trip cannot
 *     resume in place, so on open we stash the pre-expiry route in `K_sessionResumeNext`; the
 *     /auth callback consumes it and lands the user back where they were.
 *
 * Fallbacks:
 *   - `/strategies` returns an empty list (no way to authenticate) → legacy `forceLogout()`,
 *     which preserves the route via `/login?next=`.
 *   - Explicit "Log out" choice → `forceLogout('/login', { force: true })` hard wipe.
 */

import { useQueryClient } from '@tanstack/react-query'
import { Alert, Button, Spin, theme } from 'antd'
import { useCallback, useEffect, useId, useRef, useState } from 'react'

import logo from '../../assets/images/logo_big.svg'
import { useConfigContext } from '../../context/ConfigContext'
import { useModalFocus } from '../../hooks/useModalFocus'
import { useTranslation } from '../../i18n'
import AuthMethods from '../../pages/Login/AuthMethods'
import type { AuthModeType, AuthResponseType, FormType, LoginFormAlert, LoginFormType } from '../../pages/Login/Login.types'
import { loginFormAlertOf } from '../../pages/Login/loginFormAlert'
import type { AuthFailureCause } from '../../utils/authFailureCause'
import { authFailurePresentation } from '../../utils/authFailureCopy'
import { takeCarriedNext } from '../../utils/carriedNext'
import { credentialRequestOf } from '../../utils/credentialRequest'
import type { CredentialRequestResult } from '../../utils/credentialRequest'
import { invalidateAccessTokenCache } from '../../utils/getAccessToken'
import { getUserInfo } from '../../utils/getUserInfo'
import { rememberIdpLogout } from '../../utils/idpLogout'
import { dirtyEntries } from '../../utils/leaveGuard'
import { credentialUrlFailureOf, LOGIN_NO_ANSWER, loginFailureCauseOf, REQUEST_NOT_BUILT, USERNAME_WITH_COLON } from '../../utils/loginFailureCause'
import type { LoginFailureCause } from '../../utils/loginFailureCause'
import { forceLogout } from '../../utils/logout'
import { resolveNextPath, SESSION_RESUME_NEXT_KEY } from '../../utils/nextPath'
import { parseRetryAfter } from '../../utils/retryAfter'
import { DEFAULT_CAUSE, pendingSessionCause, registerSessionResumeSurface, SESSION_RESTORED_EVENT, SESSION_RESUME_EVENT, settleSessionResume } from '../../utils/sessionResume'
import { clearSignedInNote, writeSignedInNote } from '../../utils/signedInNote'
import { useSecondsUntil } from '../../utils/signInHold'
import { useSlowAnswer, withLimit } from '../../utils/signInLimit'
import { reloadTab, writeSignIn } from '../../utils/signInSession'
import { credentialLoginUrlOf } from '../../utils/strategies'
import { BrandBand, DEFAULT_LOGO_ALT } from '../BrandFrame'
import BusyWait from '../BusyWait'
import UserAvatar from '../UserAvatar'

import { useResumeWindow } from './useResumeWindow'

/** What the dialog says for each way the sign-in window ended without a session. */
const WINDOW_TEXT = {
  blocked: 'app.shell.session-resume.window.blocked',
  closed: 'app.shell.session-resume.window.closed',
  failed: 'app.shell.session-resume.sign-in-failed.plain',
  'second-step': 'app.shell.session-resume.window.second-step',
} as const

const SessionResumeModal = () => {
  const { t } = useTranslation()
  const { config } = useConfigContext()
  const queryClient = useQueryClient()
  const { token } = theme.useToken()

  const [open, setOpen] = useState(false)
  /**
   * Why the session failed, which decides what this surface offers (snowplow#1029).
   *
   * It arrives on the event's `detail`, because the discriminator is in the 401 response body and
   * only the fetch site ever holds that. `pendingSessionCause()` is the fallback for a surface
   * that mounts after the event fired.
   */
  const [cause, setCause] = useState<AuthFailureCause>(DEFAULT_CAUSE)
  const [methods, setMethods] = useState<AuthModeType[] | null>(null)
  // Set when the sign-in methods could not be read: what the service said (its HTTP status, or null when nothing answered) and when.
  const [strategiesError, setStrategiesError] = useState<{ at: Date; status: number | null } | null>(null)
  // Pressed "Try again": the methods are read once more.
  const [attempt, setAttempt] = useState(0)
  const [submitting, setSubmitting] = useState(false)
  const [alert, setAlert] = useState<LoginFormAlert | null>(null)
  const attempts = useRef(0)

  const dialogRef = useRef<HTMLDivElement>(null)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const headingId = useId()

  const authBaseUrl = config?.api.AUTHN_API_BASE_URL
  // Config-driven branding, mirroring the real Login page (falls back to the built-in logo).
  const logoSrc = config?.login?.logoUrl || logo
  const logoAlt = config?.login?.logoAlt ?? DEFAULT_LOGO_ALT

  // Single app-level mount: open on the module-level event, and register this surface so
  // raiseSessionExpired knows an in-place resume is possible (otherwise it falls back).
  useEffect(() => {
    const handleOpen = (event: Event) => {
      setAlert(null)
      setMethods(null)
      const { detail } = event as CustomEvent<AuthFailureCause | undefined>
      setCause(detail ?? pendingSessionCause())
      // Stash where the user was so a social/OIDC re-auth (a full IdP redirect) can land them
      // back here via the /auth callback. Harmless for the in-place basic/ldap flows, which
      // clear it on success; a fresh visit to /login clears it too.
      try { localStorage.setItem(SESSION_RESUME_NEXT_KEY, window.location.pathname + window.location.search) } catch { /* ignore */ }
      setOpen(true)
    }
    window.addEventListener(SESSION_RESUME_EVENT, handleOpen)
    const unregister = registerSessionResumeSurface()
    return () => {
      window.removeEventListener(SESSION_RESUME_EVENT, handleOpen)
      unregister()
    }
  }, [])

  // On open, discover the enabled strategies via the same `/strategies` call Login uses. The
  // token is dead, but `/strategies` is the pre-auth endpoint so it needs no Authorization.
  useEffect(() => {
    if (!open || !authBaseUrl) { return }
    let cancelled = false
    const discover = async () => {
      setStrategiesError(null)
      // The HTTP status once there is one, so the dialog says "answered with HTTP 503" only when something answered.
      let answered: number | null = null
      try {
        // Limited like every sign-in read (utils/signInLimit): no answer in time reads as unreachable, below.
        const list = await withLimit(async (signal) => {
          const res = await fetch(`${authBaseUrl}/strategies`, { signal })
          answered = res.status
          if (!res.ok) { throw new Error(`strategies ${res.status}`) }
          return await res.json() as AuthModeType[]
        })
        if (cancelled) { return }
        if (!Array.isArray(list) || list.length === 0) {
          // No way to authenticate → legacy fallback (forceLogout preserves the route via
          // /login?next= and offers its own re-authenticate/logout prompt). Drop the stash we
          // set on open so it can't leak into a later session's social callback.
          setOpen(false)
          try { localStorage.removeItem(SESSION_RESUME_NEXT_KEY) } catch { /* ignore */ }
          settleSessionResume('logout')
          void forceLogout()
          return
        }
        setMethods(list)
      } catch {
        if (!cancelled) { setStrategiesError({ at: new Date(), status: answered }) }
      }
    }
    void discover()
    return () => { cancelled = true }
  }, [open, authBaseUrl, attempt])

  // A sign-in that came back from the small window (components/SessionResume/resumeWindow). The SAME person (the name of the session that just
  // ended is the name that signed in) resumes in place, exactly as the password form does. Anybody else, or a session whose name is not known,
  // is what a redirect return is today: the new session is stored, the portal says whose it is, and the page is loaded afresh, so nothing of the
  // earlier person's page (queries, forms, credentials held in memory) carries on under another account. The name is compared BEFORE the
  // stored session is replaced.
  const onSignedIn = useCallback((login: AuthResponseType, method: AuthModeType) => {
    const before = getUserInfo().username
    const samePerson = Boolean(before) && before === login.user?.username
    // The one writer of the sign-in (it also tells another person's data apart); the page to land on is taken once.
    writeSignIn(login)
    rememberIdpLogout(method.extensions, method.name)
    invalidateAccessTokenCache()
    const next = takeCarriedNext(login.user?.username)
    if (samePerson) {
      clearSignedInNote()
      setOpen(false)
      settleSessionResume('resumed')
      void queryClient.invalidateQueries()
      return
    }
    writeSignedInNote({ name: login.user?.displayName || login.user?.username || null })
    window.location.assign(resolveNextPath(next))
  }, [queryClient])
  const resumeWindow = useResumeWindow({ authnBase: authBaseUrl, onSignedIn })
  const { cancel: cancelWindow } = resumeWindow
  // A busy sign-in service: both ways to start again wait for as long as it asked, and the seconds left stand under them.
  const busyWait = useSecondsUntil(resumeWindow.busy?.retryAt)

  const onLogout = useCallback(() => {
    cancelWindow()
    setOpen(false)
    try { localStorage.removeItem(SESSION_RESUME_NEXT_KEY) } catch { /* ignore */ }
    settleSessionResume('logout')
    // Explicit user choice → the old hard wipe (clean session, back to login).
    void forceLogout('/login', { force: true })
  }, [cancelWindow])

  // The page was put back by the browser and a newer sign-in of the same person is there (utils/pagePutBack.ts): nothing is left to ask.
  useEffect(() => {
    const onRestored = () => {
      cancelWindow()
      setOpen(false)
      try { localStorage.removeItem(SESSION_RESUME_NEXT_KEY) } catch { /* ignore */ }
      settleSessionResume('resumed')
      void queryClient.invalidateQueries()
    }
    window.addEventListener(SESSION_RESTORED_EVENT, onRestored)
    return () => { window.removeEventListener(SESSION_RESTORED_EVENT, onRestored) }
  }, [cancelWindow, queryClient])

  // In-place resume for the credential strategies (basic AND ldap): the same authn flow the
  // Login page uses — the request of utils/credentialRequest against the chosen strategy's URL, which for LDAP must carry
  // the LDAPConfig's name (see credentialLoginUrlOf; without it authn refuses every LDAP resume with
  // 400 MissingConfigName).
  const onCredentialSubmit = useCallback(async (
    { password, username }: LoginFormType,
    _kind: FormType,
    method: AuthModeType,
  ) => {
    if (!authBaseUrl) { return }
    // The same words, at the same place, as on the sign-in page: at the form that was submitted.
    const showAlert = (cause: LoginFailureCause, retype = false) => {
      attempts.current += 1
      setAlert(loginFormAlertOf({ attempt: attempts.current, cause, method, methods: methods ?? [], retype }))
    }
    setAlert(null)
    const target = credentialLoginUrlOf(authBaseUrl, method)
    if (!target.ok) {
      showAlert(credentialUrlFailureOf(target.reason))
      return
    }
    // A request that cannot be made is said, with the form still there to try again; nothing was sent.
    let built: CredentialRequestResult
    try {
      built = credentialRequestOf(method, target.url, { password, username })
    } catch {
      showAlert(REQUEST_NOT_BUILT)
      return
    }
    if (!built.ok) {
      showAlert(USERNAME_WITH_COLON)
      return
    }
    const { request } = built
    setSubmitting(true)
    try {
      // Limited, and never retried here: an aborted call may have reached authn (utils/signInLimit).
      const { body, ok, retryAfter, status } = await withLimit(async (signal) => {
        const res = await fetch(request.url, { ...request.init, signal })
        return { body: await res.json().catch(() => null) as unknown, ok: res.ok, retryAfter: parseRetryAfter(res.headers.get('Retry-After')), status: res.status }
      })
      if (!ok) {
        const cause = loginFailureCauseOf(status, body, 'password', { retryAfter })
        showAlert(cause, cause.action === 'retype')
        return
      }
      // A 2xx that is not JSON is no session: the catch below reads it as no answer, as it always did.
      if (body === null) { throw new Error('sign-in answered 2xx with a body that is not JSON') }
      const data = body as AuthResponseType
      // Store the fresh session exactly where Login puts it…
      // Another person may have signed in on this browser after the first one's session ran out: writeSignIn clears the earlier person's data first.
      const anotherPerson = writeSignIn(data)
      // A different person may have signed in here: the note of who an earlier automatic sign-in opened is no longer true.
      clearSignedInNote()
      rememberIdpLogout(undefined)
      // …and drop the module-level token cache so the very next fetch uses the new token.
      invalidateAccessTokenCache()
      // In-place resume: no IdP round-trip, so the stashed route is not needed.
      try { localStorage.removeItem(SESSION_RESUME_NEXT_KEY) } catch { /* ignore */ }
      cancelWindow()
      setOpen(false)
      settleSessionResume('resumed')
      // Another person: the page still holds the earlier one's memory, so it is loaded again, and nothing is refetched for a page that is going away.
      // This is the last line of the resume: the tab saves nothing from the moment another person was noticed, so the load must follow.
      if (anotherPerson) {
        reloadTab()
        return
      }
      // Resume in place: invalidate everything — active queries (including the 401-errored
      // widget queries on screen) refetch with the fresh token; no navigation, no state loss.
      await queryClient.invalidateQueries()
    } catch {
      showAlert({ ...LOGIN_NO_ANSWER, text: t('app.shell.session-resume.unreachable-retry') })
    } finally {
      setSubmitting(false)
    }
  }, [authBaseUrl, cancelWindow, methods, queryClient, t])

  // Checking the methods, or signing in: after a few seconds the surface says it is still waiting.
  const slow = useSlowAnswer(open && ((methods === null && !strategiesError) || submitting))

  // The sign-in service could not be reached: the dialog says that, whatever the session's own state was; nothing is wrong with the account.
  const presentation = strategiesError && authFailurePresentation(cause).showAuthForm
    ? { ...authFailurePresentation(cause), description: t('app.shell.session-resume.unreachable-description'), title: t('app.shell.session-resume.unreachable-title') }
    : authFailurePresentation(cause)
  // WHO is signing back in: the session that just expired belonged to this person (K_user is still there until
  // the sign-out or the fresh sign-in replaces it). Shown, and the username field is read-only, so nobody signs in
  // as someone else over this page's state; "Not you? Sign out" is the way to be someone else.
  const { displayName, username } = getUserInfo()
  const who = displayName || username || ''
  const credentialMethods = (methods ?? []).filter(({ kind }) => kind === 'basic' || kind === 'ldap')
  const inPlace = credentialMethods.length > 0
  // The name row carries its own "Not you? Sign out": where it is shown the bottom one would be a second way to do the same thing.
  const nameRowShown = presentation.showAuthForm && inPlace && !!username
  // The small sign-in window ended without a session: the dialog says why (a refusal says its own sentence), and the page's own sign-in stays
  // as the second way. What would be lost there is said only when a form with changes is open, in the one sentence under the buttons that says the person comes back to this page.
  const windowState = resumeWindow.state
  const windowNotDone = windowState === 'blocked' || windowState === 'closed' || windowState === 'failed' || windowState === 'second-step'
  const windowFailureText = resumeWindow.refusal ?? t(WINDOW_TEXT[windowState === 'idle' || windowState === 'waiting' ? 'failed' : windowState])
  const unsavedText = windowNotDone && dirtyEntries('page').length + dirtyEntries('drawer').length > 0 ? t('app.shell.session-resume.window.unsaved') : null
  // A modal dialog over the whole app (audit X4 K1): focus moves in, Tab stays in, the app behind
  // is inert, and focus goes back on close. See useModalFocus.
  useModalFocus(open, dialogRef, headingRef, presentation.showAuthForm && methods !== null)

  // A background 401 must NOT leave the errored dashboard peeking through a floating modal
  // (that read as "broken"). Instead this renders a FULL-VIEWPORT opaque login surface that
  // fully covers the stale/errored content — visually a clean login page — while the in-place
  // resume still preserves the route + state (queryClient.invalidateQueries on success, no nav).
  if (!open) {
    return null
  }
  return (
    <div
      aria-labelledby={headingId}
      aria-modal='true'
      ref={dialogRef}
      role='dialog'
      style={{
        background: token.colorBgLayout,
        display: 'flex',
        inset: 0,
        overflow: 'auto',
        padding: 'var(--spacing-lg)',
        position: 'fixed',
        zIndex: 2000,
      }}
    >
      <div
        style={{
          background: token.colorBgContainer,
          border: `1px solid ${token.colorBorderSecondary}`,
          borderRadius: token.borderRadiusLG,
          boxShadow: token.boxShadowSecondary,
          // Centred by its own auto margins while it fits. A card taller than the window starts at the top padding instead:
          // centring it from the outer box put its first part above the scrollable area, where nothing reaches.
          margin: 'auto',
          maxWidth: 400,
          overflow: 'hidden',
          width: '100%',
        }}
      >
        {/* The sign-in card's own band: the logo is a LIGHT mark (the bundled one, and a tenant's
            `login.logoUrl` is documented as one), so it sits on the brand gradient, whose stops are
            the same in both themes. Bare on the card it was white on white in light mode. */}
        <BrandBand logoAlt={logoAlt} logoSrc={logoSrc} />
        <div style={{ padding: 'var(--spacing-xl)' }}>
          {/* The heading takes focus from script so the dialog is announced by name. It is not a stop (tabIndex -1), so
              a person tabbing never lands on it and no ring is drawn on it; every control keeps its own. */}
          <h2 id={headingId} ref={headingRef} style={{ color: token.colorText, marginBottom: 'var(--spacing-sm)', marginTop: 0, outline: 'none' }} tabIndex={-1}>
            {presentation.title}
          </h2>
          <p style={{ color: token.colorTextSecondary, marginBottom: 'var(--spacing-lg)', marginTop: 0 }}>
            {presentation.description}
          </p>
          {!presentation.showAuthForm && cause.reason !== null && (
            // The raw reason, so the person can quote it to whoever administers the cluster.
            // Without it, "ask an administrator" sends them to ask about nothing in particular.
            // The plain sentence above is the message; the reason sits behind a collapsed disclosure.
            <details style={{ color: token.colorTextSecondary, marginBottom: 'var(--spacing-md)' }}>
              <summary style={{ cursor: 'pointer' }}>{t('app.shell.session-resume.details')}</summary>
              <p style={{ marginBottom: 0, marginTop: 'var(--spacing-xs)' }}>
                {t('app.shell.session-resume.reported-by-server', { reason: cause.reason })}
              </p>
            </details>
          )}
          {presentation.showAuthForm && strategiesError && (
            <>
              {/* Said aloud when the dialog changes to this state (the visible words are the heading and the line below it). */}
              <span role='alert' style={{ clip: 'rect(0 0 0 0)', height: 1, overflow: 'hidden', position: 'absolute', whiteSpace: 'nowrap', width: 1 }}>
                {t('app.shell.session-resume.unreachable-log-out')}
              </span>
              {/* Both ways forward side by side (Try again is the main one), then the code said once, small, in plain words and with the time, for whoever the person tells. */}
              <div style={{ alignItems: 'center', display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-sm)' }}>
                <Button onClick={() => { setAttempt((count) => count + 1) }} type='primary'>{t('app.shell.session-resume.retry')}</Button>
                <Button onClick={onLogout}>{t('app.shell.session-resume.log-out')}</Button>
              </div>
              <p style={{ color: token.colorTextSecondary, fontSize: token.fontSizeSM, marginBottom: 0, marginTop: 'var(--spacing-sm)' }}>
                {t(strategiesError.status === null ? 'app.shell.session-resume.no-answer' : 'app.shell.session-resume.answered', { status: strategiesError.status ?? '', time: strategiesError.at.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) })}
              </p>
            </>
          )}
          {nameRowShown && (
            <div style={{ alignItems: 'center', display: 'flex', gap: 'var(--spacing-sm)', marginBottom: 'var(--spacing-md)' }}>
              <UserAvatar decorative name={who} size={32} />
              <div style={{ flex: 1, minWidth: 0 }}>
                <div style={{ color: token.colorText, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis' }}>{who}</div>
                <div style={{ color: token.colorTextSecondary, fontSize: token.fontSizeSM }}>{t('app.shell.session-resume.signing-in-as')}</div>
              </div>
              <Button onClick={onLogout} type='link'>{t('app.shell.session-resume.not-you')}</Button>
            </div>
          )}
          {presentation.showAuthForm && methods === null && !strategiesError && (
            <div aria-live='polite' role='status' style={{ alignItems: 'center', color: token.colorTextSecondary, display: 'flex', gap: 'var(--spacing-sm)' }}>
              <Spin size='small' />
              <span>{t('app.shell.session-resume.loading-methods')}</span>
            </div>
          )}
          {slow && (
            <p aria-live='polite' role='status' style={{ color: token.colorTextSecondary, marginBottom: 'var(--spacing-md)', marginTop: 0 }}>
              {t('app.auth.login.slow')}
            </p>
          )}
          {presentation.showAuthForm && methods && (
            <AuthMethods
              alert={alert ?? undefined}
              fixedUsername={inPlace ? username : undefined}
              headingLevel={3}
              isLoading={submitting}
              methods={methods}
              onCredentialSubmit={(values, kind, method) => { void onCredentialSubmit(values, kind, method) }}
              onSocialSignIn={resumeWindow.start}
            />
          )}
          {presentation.showAuthForm && methods && windowState === 'waiting' && (
            <p aria-live='polite' role='status' style={{ color: token.colorTextSecondary, marginBottom: 0, marginTop: 'var(--spacing-md)' }}>
              {t('app.shell.session-resume.window.waiting')}
            </p>
          )}
          {presentation.showAuthForm && methods && windowNotDone && (
            <div role='alert' style={{ marginTop: 'var(--spacing-md)' }}>
              <Alert message={windowFailureText} showIcon type='warning' />
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 'var(--spacing-sm)', marginTop: 'var(--spacing-sm)' }}>
                {windowState !== 'second-step' && <Button disabled={busyWait > 0} onClick={() => { if (resumeWindow.method) { resumeWindow.start(resumeWindow.method) } }} type='primary'>{t(resumeWindow.busy ? 'app.auth.sign-in-busy.try-again' : 'app.shell.session-resume.window.again')}</Button>}
                <Button disabled={busyWait > 0} onClick={resumeWindow.redirect}>{t('app.shell.session-resume.window.on-this-page')}</Button>
              </div>
              {resumeWindow.busy && <BusyWait align='start' seconds={busyWait} />}
              <p style={{ color: token.colorTextSecondary, fontSize: token.fontSizeSM, marginBottom: 0, marginTop: 'var(--spacing-sm)' }}>{unsavedText ?? t('app.shell.session-resume.kept-sso')}</p>
            </div>
          )}
          {presentation.showAuthForm && methods && !windowNotDone && windowState !== 'waiting' && (
            <p style={{ color: token.colorTextSecondary, fontSize: token.fontSizeSM, marginBottom: 0, marginTop: 'var(--spacing-md)' }}>
              {t('app.shell.session-resume.kept')}
            </p>
          )}
          {!nameRowShown && !(presentation.showAuthForm && strategiesError) && (
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 'var(--spacing-sm)' }}>
              <Button onClick={onLogout} type='text'>{inPlace || !methods ? t('app.shell.session-resume.log-out') : t('app.shell.session-resume.sign-out-instead')}</Button>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

export default SessionResumeModal
