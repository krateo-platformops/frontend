// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetSessionResume, registerSessionResumeSurface, SESSION_RESUME_EVENT } from '../utils/sessionResume'

import { clearStepUpCredentials, credentialStatus } from './stepUpCredential'
import { handleStepUpReturn, isStepUpState, resolveStepUpOffer, startStepUp } from './stepUpFlow'
import { clearResume, PENDING_TTL_MS, pendingResume, STEP_UP_PENDING_KEY, STEP_UP_STATE_PREFIX, savePending } from './stepUpPending'
import { signIn, stepUpToken } from './testSupport'

const AUTHN = 'https://authn.example.com'
const oidc = {
  extensions: {
    authCodeURL: 'https://idp.example.com/auth?client_id=c&redirect_uri=https%3A%2F%2Fportal.example.com%2Fauth%3Fkind%3Doidc',
    redirectURL: 'https://portal.example.com/auth?kind=oidc',
    stepUpAcrValues: 'gold',
    stepUpAuthCodeURL: 'https://idp.example.com/auth?client_id=c&redirect_uri=https%3A%2F%2Fportal.example.com%2Fauth%3Fkind%3Doidc&acr_values=gold&max_age=300',
    stepUpMaxAge: '300',
    stepUpPath: '/oidc/stepup',
  },
  kind: 'oidc',
  name: 'idp',
  path: '/oidc/login',
}
const NO_STEP_UP = { ...oidc, extensions: { authCodeURL: oidc.extensions.authCodeURL, redirectURL: oidc.extensions.redirectURL } }

const json = (status: number, body: unknown) => Promise.resolve({ json: () => Promise.resolve(body), ok: status < 300, status } as Response)
const failure = (reason: string, status = 403) => json(status, { details: { causes: [{ reason }] }, kind: 'Status' })

const pending = (over = {}) => ({
  acr: 'gold',
  action: { actionId: 'approve', rowDigest: 'a'.repeat(64), widget: 'Table:krateo-system/requests' },
  at: Date.now(),
  returnTo: '/access-requests?tab=waiting',
  state: `${STEP_UP_STATE_PREFIX}abc`,
  verifier: 'verifier-1',
  ...over,
})

/** A fetch that serves /strategies and the step-up POST; `exchange` is what authn answers the code with. */
const serve = (exchange: () => Promise<Response>, strategies: unknown[] = [oidc]) => {
  const fetchMock = vi.fn((url: string) => (url.endsWith('/strategies') ? json(200, strategies) : exchange()))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
/** A clean browser, signed in as the admin. */
const reset = () => {
  localStorage.clear()
  sessionStorage.clear()
  clearStepUpCredentials()
  clearResume()
  signIn('admin@example.com')
}

const exchangeCalls = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.filter(([url]) => !(url).endsWith('/strategies'))

describe('the step-up trip, out', () => {
  beforeEach(reset)

  it('offers step-up only for the OIDC strategy the person signed in with, when authn advertises it', async () => {
    serve(() => json(200, {}))
    expect(await resolveStepUpOffer(AUTHN)).toMatchObject({ authCodeURL: oidc.extensions.stepUpAuthCodeURL, name: 'idp', ok: true, path: '/oidc/stepup' })
  })

  it.each([
    ['basic', { kind: 'basic' }],
    ['ldap', { kind: 'ldap', name: 'corp' }],
    ['oauth', { kind: 'oauth', name: 'idp' }],
    ['an older session with no strategy', null],
  ])('%s sign-in: not configured', async (_name, strategy) => {
    signIn('admin@example.com', strategy)
    serve(() => json(200, {}))
    expect(await resolveStepUpOffer(AUTHN)).toEqual({ ok: false, reason: 'not-configured' })
  })

  it('an OIDC config with no step-up extensions: not configured', async () => {
    serve(() => json(200, {}), [NO_STEP_UP])
    expect(await resolveStepUpOffer(AUTHN)).toEqual({ ok: false, reason: 'not-configured' })
  })

  it('does not take another OIDC config for the person\'s own', async () => {
    serve(() => json(200, {}), [{ ...oidc, name: 'other' }])
    expect(await resolveStepUpOffer(AUTHN)).toEqual({ ok: false, reason: 'not-configured' })
  })

  it('unreachable /strategies is not "not configured"', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down'))))
    expect(await resolveStepUpOffer(AUTHN)).toMatchObject({ ok: false, reason: 'unavailable' })
  })

  it('redirects to authn\'s step-up request with the portal\'s OWN state and a PKCE challenge, and saves exactly the trip', async () => {
    serve(() => json(200, {}))
    const offer = await resolveStepUpOffer(AUTHN)
    if (!offer.ok) { throw new Error('no offer') }
    const assign = vi.fn()
    const action = { actionId: 'approve', rowDigest: 'a'.repeat(64), widget: 'Table:krateo-system/requests' }
    expect(await startStepUp(offer, { acr: 'gold', action, returnTo: '/access-requests?tab=waiting' }, assign)).toBe(true)

    const url = new URL(assign.mock.calls[0][0] as string)
    expect(url.origin + url.pathname).toBe('https://idp.example.com/auth')
    expect(url.searchParams.get('acr_values')).toBe('gold')
    expect(url.searchParams.get('max_age')).toBe('300')
    expect(url.searchParams.get('state')).toMatch(/^stepup\.[A-Za-z0-9_-]{43}$/)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('code_challenge')).toBeTruthy()

    const saved = JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string) as Record<string, unknown>
    // ONLY these. No credential, no token, no body.
    expect(Object.keys(saved).sort()).toEqual(['acr', 'action', 'at', 'returnTo', 'state', 'verifier'])
    expect(saved.state).toBe(url.searchParams.get('state'))
    expect(saved.returnTo).toBe('/access-requests?tab=waiting')
    expect(saved.action).toEqual(action)
    // A check value crosses the trip, never a cell: no value of the row is anywhere in the stored JSON.
    expect(sessionStorage.getItem(STEP_UP_PENDING_KEY)).not.toContain('req-1')
    expect(Object.keys(saved.action as object).sort()).toEqual(['actionId', 'rowDigest', 'widget'])
    expect(saved.acr).toBe('gold')
    expect(typeof saved.verifier).toBe('string')
    expect(JSON.stringify(sessionStorage)).not.toContain('session-token')
    // The login state key is not borrowed.
    expect(localStorage.getItem('KrateoSL')).toBeNull()
  })

  it('a trip with nothing to reopen carries what the way back says; one with an action carries nothing of it', async () => {
    serve(() => json(200, {}))
    const offer = await resolveStepUpOffer(AUTHN)
    if (!offer.ok) { throw new Error('no offer') }
    const assign = vi.fn()
    await startStepUp(offer, { acr: 'gold', action: null, after: 'form', returnTo: '/p' }, assign)
    expect((JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string) as Record<string, unknown>).after).toBe('form')
    await startStepUp(offer, { acr: 'gold', action: { actionId: 'a', widget: 'Button:ns/b' }, after: 'form', returnTo: '/p' }, assign)
    expect(JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string)).not.toHaveProperty('after')
    await startStepUp(offer, { acr: 'gold', action: null, returnTo: '/p' }, assign)
    expect(JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string)).not.toHaveProperty('after')
  })

  it('a step-up state is told from a login one by its prefix', () => {
    expect(isStepUpState('stepup.x')).toBe(true)
    expect(isStepUpState('abc')).toBe(false)
    expect(isStepUpState(null)).toBe(false)
  })
})

describe('the step-up trip, back', () => {
  beforeEach(() => {
    reset()
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const back = (over: Partial<{ code: string | null; state: string | null; error: string | null }> = {}) =>
    handleStepUpReturn({ code: 'code-1', error: null, state: `${STEP_UP_STATE_PREFIX}abc`, ...over }, AUTHN)

  it('success with nothing to reopen: the return says what the page is to say (form, or press again), and requests no reopen', async () => {
    const answer = () => json(200, { accessToken: stepUpToken('admin@example.com'), groups: ['krateo:loa:2'], user: { username: 'admin@example.com' } })
    serve(answer)
    savePending({ ...pending(), action: null, after: 'form' })
    expect(await back()).toEqual({ back: 'form', returnTo: '/access-requests?tab=waiting' })
    expect(pendingResume()).toBeNull()
    reset()
    serve(answer)
    savePending({ ...pending(), action: null, after: 'again' })
    expect(await back()).toEqual({ back: 'again', returnTo: '/access-requests?tab=waiting' })
    expect(pendingResume()).toBeNull()
  })

  it('success with nothing to reopen and nothing to say (a set partly written): the return says nothing', async () => {
    serve(() => json(200, { accessToken: stepUpToken('admin@example.com'), groups: ['krateo:loa:2'], user: { username: 'admin@example.com' } }))
    savePending({ ...pending(), action: null })
    expect(await back()).toEqual({ returnTo: '/access-requests?tab=waiting' })
  })

  it('success: posts the code with the verifier, holds the credential IN MEMORY, spends the trip, and reopens the action', async () => {
    const token = stepUpToken('admin@example.com')
    const fetchMock = serve(() => json(200, { accessToken: token, groups: ['krateo:loa:2'], user: { username: 'admin@example.com' } }))
    savePending(pending())

    const result = await back()

    expect(result).toEqual({ returnTo: '/access-requests?tab=waiting' })
    const [[url, init]] = exchangeCalls(fetchMock) as unknown as [[string, RequestInit]]
    expect(url).toBe(`${AUTHN}/oidc/stepup?name=idp`)
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ 'X-Auth-Code': 'code-1', 'X-Code-Verifier': 'verifier-1' })

    const status = credentialStatus('gold', 'admin@example.com')
    expect(status.state === 'valid' && status.credential.token).toBe(token)
    expect(sessionStorage.getItem(STEP_UP_PENDING_KEY)).toBeNull()
    expect(JSON.stringify({ ...localStorage })).not.toContain(token)
    expect(JSON.stringify({ ...sessionStorage })).not.toContain(token)
    expect(pendingResume()).toEqual({ acr: 'gold', action: pending().action })
    // The session credential is untouched.
    expect((JSON.parse(localStorage.getItem('K_user') as string) as { accessToken: string }).accessToken).toBe('session-token')
  })

  it('a return with no trip in this tab is "not used": nothing is exchanged and the page loads at home', async () => {
    const fetchMock = serve(() => json(200, {}))
    expect(await back()).toEqual({ notice: { kind: 'not-used' }, returnTo: '/' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a state that does not match the trip is "not used", nothing is exchanged, and the trip is spent', async () => {
    const fetchMock = serve(() => json(200, {}))
    savePending(pending())
    expect(await back({ state: `${STEP_UP_STATE_PREFIX}other` })).toEqual({ notice: { kind: 'not-used' }, returnTo: '/' })
    expect(exchangeCalls(fetchMock)).toHaveLength(0)
    expect(sessionStorage.getItem(STEP_UP_PENDING_KEY)).toBeNull()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    expect(pendingResume()).toBeNull()
  })

  it('a trip older than its lifetime does not match', async () => {
    serve(() => json(200, {}))
    savePending(pending({ at: Date.now() - PENDING_TTL_MS - 1 }))
    expect((await back()).notice).toEqual({ kind: 'not-used' })
  })

  it('a different person: discarded, never held, never reopened', async () => {
    serve(() => json(200, { accessToken: stepUpToken('someone.else@example.com') }))
    savePending(pending())
    expect(await back()).toEqual({ notice: { kind: 'different-person' }, returnTo: '/access-requests?tab=waiting' })
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    expect(credentialStatus('gold', 'someone.else@example.com').state).toBe('none')
    expect(pendingResume()).toBeNull()
  })

  it('a credential that is not in the loa:2 group is the account\'s limit', async () => {
    serve(() => json(200, { accessToken: stepUpToken('admin@example.com', 900_000, Date.now(), []) }))
    savePending(pending())
    expect((await back()).notice).toEqual({ kind: 'cannot-reach' })
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
  })

  it('an already-expired credential is not held', async () => {
    serve(() => json(200, { accessToken: stepUpToken('admin@example.com', -60_000) }))
    savePending(pending())
    expect((await back()).notice?.kind).toBe('failed')
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
  })

  it('a cluster policy that refuses the credential (403 CredentialRefused) is told in our words, with no retry on it', async () => {
    serve(() => json(403, { details: { causes: [{ message: 'denied: [krateo:trial-expired]', policyCode: 'trial-expired', reason: 'CredentialRefused' }] }, kind: 'Status' }))
    savePending(pending())
    const { notice } = await back()
    expect(notice).toEqual({ kind: 'failed', text: 'Your trial has expired.', title: 'Sign-in refused' })
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
  })

  it('InsufficientAssurance: the account cannot reach the level, offered once (no retry on the notice)', async () => {
    serve(() => failure('InsufficientAssurance'))
    savePending(pending())
    const result = await back()
    expect(result.notice).toEqual({ kind: 'cannot-reach' })
    expect(result.notice).not.toHaveProperty('retry')
  })

  it('StaleAuthentication: "took too long", and Verify again carries what a repeat of the trip needs', async () => {
    serve(() => failure('StaleAuthentication'))
    savePending(pending())
    expect((await back()).notice).toEqual({
      kind: 'stale',
      retry: { acr: 'gold', action: pending().action, redone: true, returnTo: '/access-requests?tab=waiting' },
    })
    // Nothing was saved by the failure: the repeat saves its own trip.
    expect(sessionStorage.getItem(STEP_UP_PENDING_KEY)).toBeNull()
  })

  it('Verify again is ONE redo: the trip it makes is marked, and a second Stale from it is the administrator\'s (not configured), with no retry', async () => {
    serve(() => failure('StaleAuthentication'))
    savePending(pending())
    const first = (await back()).notice
    expect(first).toMatchObject({ kind: 'stale', retry: { redone: true } })

    // The redo: the same trip, made as the redo, remembers that.
    const offer = await resolveStepUpOffer(AUTHN)
    if (!offer.ok) { throw new Error('no offer') }
    await startStepUp(offer, (first as { retry: { acr: string; action: null; returnTo: string; redone: boolean } }).retry, vi.fn())
    const saved = JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string) as { redone?: boolean; state: string }
    expect(saved.redone).toBe(true)

    const second = await handleStepUpReturn({ code: 'again', error: null, state: saved.state }, AUTHN)
    expect(second.notice).toEqual({ kind: 'not-configured' })
    expect(second.notice).not.toHaveProperty('retry')
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
  })

  it('SecondFactorRequired at the step-up exchange: one more round with the same trip, marked, carrying the page and the action waiting; nothing held', async () => {
    serve(() => failure('SecondFactorRequired'))
    savePending(pending())
    const result = await back()
    expect(result.notice).toEqual({
      kind: 'second-factor',
      retry: { acr: 'gold', action: pending().action, returnTo: '/access-requests?tab=waiting', secondRound: true },
    })
    expect(result.returnTo).toBe('/access-requests?tab=waiting')
    expect(sessionStorage.getItem(STEP_UP_PENDING_KEY)).toBeNull()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
  })

  it('the one more round: it goes to the provider with the step-up address and remembers it is that round; a second refusal in a row stops there, and the action then runs after a fresh success', async () => {
    serve(() => failure('SecondFactorRequired'))
    savePending(pending())
    const first = (await back()).notice as { kind: string; retry: { acr: string; action: null; returnTo: string; secondRound: boolean } }
    expect(first.kind).toBe('second-factor')

    const offer = await resolveStepUpOffer(AUTHN)
    if (!offer.ok) { throw new Error('no offer') }
    const assign = vi.fn()
    await startStepUp(offer, first.retry, assign)
    expect(assign).toHaveBeenCalledTimes(1)
    expect(String(assign.mock.calls[0][0])).toContain(new URL(offer.authCodeURL).origin)
    const saved = JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string) as { secondRound?: boolean; redone?: boolean; action: unknown; state: string }
    expect(saved.secondRound).toBe(true)
    expect(saved).not.toHaveProperty('redone')
    expect(saved.action).toEqual(pending().action)

    // Refused again straight after: told the service did not report a second factor. The button's trip is not marked: from the beginning, never a loop.
    const second = await handleStepUpReturn({ code: 'again', error: null, state: saved.state }, AUTHN)
    expect(second.notice).toEqual({
      kind: 'second-factor-refused',
      retry: { acr: 'gold', action: pending().action, returnTo: '/access-requests?tab=waiting' },
    })
    expect(second.notice).not.toHaveProperty('retry.secondRound')
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    expect(pendingResume()).toBeNull()
  })

  it('the round that is accepted holds the credential and asks the page to reopen the action that was waiting', async () => {
    serve(() => json(200, { accessToken: stepUpToken('admin@example.com') }))
    savePending({ ...pending(), secondRound: true })
    const result = await back()
    expect(result.notice).toBeUndefined()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('valid')
    expect(pendingResume()).toEqual({ acr: 'gold', action: pending().action })
  })

  it('a first trip is not marked as a round either', async () => {
    serve(() => json(200, {}))
    const offer = await resolveStepUpOffer(AUTHN)
    if (!offer.ok) { throw new Error('no offer') }
    await startStepUp(offer, { acr: 'gold', action: null, returnTo: '/' }, vi.fn())
    expect(JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string)).not.toHaveProperty('secondRound')
  })

  it('a first trip is not marked as a redo', async () => {
    serve(() => json(200, {}))
    const offer = await resolveStepUpOffer(AUTHN)
    if (!offer.ok) { throw new Error('no offer') }
    await startStepUp(offer, { acr: 'gold', action: null, returnTo: '/' }, vi.fn())
    expect(JSON.parse(sessionStorage.getItem(STEP_UP_PENDING_KEY) as string)).not.toHaveProperty('redone')
  })

  it('an offer with NO stepUpMaxAge (code-only step-up) is still an offer: only the URL and the path are needed', async () => {
    const { stepUpMaxAge: _omitted, ...extensions } = oidc.extensions
    serve(() => json(200, {}), [{ ...oidc, extensions }])
    expect(await resolveStepUpOffer(AUTHN)).toMatchObject({ authCodeURL: oidc.extensions.stepUpAuthCodeURL, ok: true, path: '/oidc/stepup' })
  })

  it.each(['StepUpNotEnabled', 'StepUpMisconfigured'])('%s: not configured', async (reason) => {
    serve(() => failure(reason, reason === 'StepUpNotEnabled' ? 403 : 500))
    savePending(pending())
    expect((await back()).notice).toEqual({ kind: 'not-configured' })
  })

  it('AccountBlocked at the exchange: told once in our words, nothing held, no retry on the notice', async () => {
    serve(() => failure('AccountBlocked'))
    savePending(pending())
    const result = await back()
    expect(result.notice).toEqual({ kind: 'failed', text: 'This account is blocked. Please contact your administrator.', title: 'Sign-in unavailable' })
    expect(result.notice).not.toHaveProperty('retry')
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
  })

  it('a 403 with another cause at the exchange stays as it was (a refusal in the classified words, not "blocked")', async () => {
    serve(() => failure('SomeCauseNewerThanThis'))
    savePending(pending())
    const { notice } = await back()
    expect(notice?.kind).toBe('failed')
    expect(notice?.text).not.toMatch(/blocked/i)
  })

  it('SessionEnded at the exchange (the popup and the redirect share it): said in the notice, nothing raised from here (the transport decides), nothing retried', async () => {
    const raised: unknown[] = []
    const listener = (event: Event) => { raised.push((event as CustomEvent).detail) }
    window.addEventListener(SESSION_RESUME_EVENT, listener)
    const unregister = registerSessionResumeSurface()
    try {
      const fetchMock = serve(() => failure('SessionEnded', 401))
      savePending(pending())
      const result = await back()
      expect(result.notice).toMatchObject({ kind: 'failed', text: 'Your sign-in was ended. Please sign in again.' })
      expect(raised).toEqual([])
      expect(exchangeCalls(fetchMock)).toHaveLength(1)
      expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    } finally {
      window.removeEventListener(SESSION_RESUME_EVENT, listener)
      unregister()
      __resetSessionResume()
    }
  })

  it('IssuanceFailed is authn\'s fault, said as such', async () => {
    serve(() => failure('IssuanceFailed', 500))
    savePending(pending())
    expect((await back()).notice?.kind).toBe('failed')
  })

  it('the provider\'s own refusal (the person cancelled): nothing exchanged, back to the page, "not used"', async () => {
    const fetchMock = serve(() => json(200, {}))
    savePending(pending())
    expect(await back({ code: null, error: 'access_denied' })).toEqual({ notice: { kind: 'not-used' }, returnTo: '/access-requests?tab=waiting' })
    expect(exchangeCalls(fetchMock)).toHaveLength(0)
  })

  it('a saved return that is not a same-site path is not followed', async () => {
    serve(() => json(200, { accessToken: stepUpToken('admin@example.com') }))
    savePending(pending({ returnTo: '//evil.example.com/x' }))
    expect((await back()).returnTo).toBe('/')
  })

  it('a trip with no reopenable action just comes back, and the credential is held for the next try', async () => {
    serve(() => json(200, { accessToken: stepUpToken('admin@example.com') }))
    savePending(pending({ action: null }))
    expect(await back()).toEqual({ returnTo: '/access-requests?tab=waiting' })
    expect(pendingResume()).toBeNull()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('valid')
  })
})

describe('the sign-in service is busy when the step-up comes back', () => {
  beforeEach(reset)
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  const busy = (reason: string, retryAfter: string | null) => () => Promise.resolve(new Response(JSON.stringify({ details: { causes: [{ message: 'raw text', reason }] }, message: 'raw text' }), { headers: retryAfter === null ? {} : { 'Retry-After': retryAfter }, status: 503 }))
  const back = () => handleStepUpReturn({ code: 'code-1', error: null, state: `${STEP_UP_STATE_PREFIX}abc` }, AUTHN)

  it('the action is kept for the next trip, which stays what this one was, and may start once the wait is over', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const fetchMock = serve(busy('SignInLimitReached', '5'))
    savePending(pending({ redone: true, secondRound: true }))
    const before = Date.now()
    const { notice, returnTo } = await back()
    expect(returnTo).toBe('/access-requests?tab=waiting')
    expect(notice).toMatchObject({
      kind: 'busy',
      retry: { acr: 'gold', action: pending().action, redone: true, returnTo: '/access-requests?tab=waiting', secondRound: true },
      text: 'Too many people are signing in right now. Try again in a few seconds.',
      title: 'Verification not completed',
    })
    expect(notice?.retryAt).toBeGreaterThanOrEqual(before + 5000)
    expect(exchangeCalls(fetchMock)).toHaveLength(1)
    // Nothing is verified and nothing reopens yet.
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    expect(pendingResume()).toBeNull()
  })

  it('a certificate that did not come in time has its own sentence; with no Retry-After there is no wait', async () => {
    serve(busy('SignerTimeout', null))
    savePending(pending())
    const { notice } = await back()
    expect(notice?.text).toBe('The platform couldn’t finish your verification in time. It’s not because of anything you did. Try again in a few seconds.')
    expect(notice?.retryAt).toBeUndefined()
  })
})
