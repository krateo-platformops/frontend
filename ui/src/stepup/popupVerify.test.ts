// @vitest-environment jsdom
/**
 * The code step in a popup: the window is opened SYNCHRONOUSLY in the click, the verifier stays in memory, a message
 * is accepted only from this origin and for the state the window was sent with, and a window closed with no message
 * is "not completed".
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetSessionResume, registerSessionResumeSurface, SESSION_RESUME_EVENT } from '../utils/sessionResume'

import { openVerifyPopup, type PopupDeps, resetPopupForTests, STEP_UP_MESSAGE, STEP_UP_POPUP_NAME } from './popupVerify'
import { clearStepUpCredentials, credentialStatus } from './stepUpCredential'
import type { StepUpOffer } from './stepUpFlow'
import { signIn, stepUpToken } from './testSupport'

const AUTHN = 'https://authn.example.com'
const ORIGIN = 'https://portal.example.com'
const offer: Extract<StepUpOffer, { ok: true }> = {
  acrValues: ['gold'],
  authCodeURL: 'https://idp.example.com/auth?client_id=c&redirect_uri=https%3A%2F%2Fportal.example.com%2Fauth&acr_values=gold',
  name: 'idp',
  ok: true,
  path: '/oidc/stepup',
}

const made: { last?: object } = {}
const fakePopup = () => {
  const popup = { close: vi.fn(function close(this: { closed: boolean }) { this.closed = true }), closed: false, focus: vi.fn(), location: { href: '' } }
  made.last = popup
  return popup
}
const depsFor = (popup: ReturnType<typeof fakePopup> | null): PopupDeps & { open: ReturnType<typeof vi.fn> } => ({
  open: vi.fn(() => popup as unknown as Window | null),
  origin: ORIGIN,
  sessionUsername: () => 'admin@example.com',
})
const json = (status: number, body: unknown) => Promise.resolve({ json: () => Promise.resolve(body), ok: status < 300, status } as Response)
/** `source` defaults to the window the test opened last: a message from the popup itself. */
const message = (init: { origin?: string; data: unknown; source?: object | null }) => window.dispatchEvent(new MessageEvent('message', {
  data: init.data, origin: init.origin ?? ORIGIN, source: (init.source === undefined ? made.last : init.source) as MessageEventSource | null,
}))
/** The `state` the popup was sent to. */
const stateOf = (popup: ReturnType<typeof fakePopup>) => new URL(popup.location.href).searchParams.get('state') as string
const sent = async (popup: ReturnType<typeof fakePopup>) => {
  await vi.waitFor(() => { expect(popup.location.href).not.toBe('') })
}

describe('the code step in a popup', () => {
  beforeEach(() => {
    localStorage.clear()
    sessionStorage.clear()
    clearStepUpCredentials()
    resetPopupForTests()
    signIn('admin@example.com')
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.useRealTimers()
  })

  it('opens the named window in the SAME tick as the call, before anything is awaited, and only then sends it to the provider', async () => {
    const popup = fakePopup()
    const deps = depsFor(popup)
    const session = openVerifyPopup(offer, 'gold', AUTHN, deps)
    // Synchronously: the window exists, with nothing in it yet.
    expect(session).not.toBeNull()
    expect(deps.open).toHaveBeenCalledTimes(1)
    expect(deps.open).toHaveBeenCalledWith('', STEP_UP_POPUP_NAME, expect.stringContaining('popup'))
    expect(popup.location.href).toBe('')

    await sent(popup)
    const url = new URL(popup.location.href)
    expect(url.origin + url.pathname).toBe('https://idp.example.com/auth')
    expect(url.searchParams.get('state')).toMatch(/^stepup\.[A-Za-z0-9_-]{43}$/)
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('acr_values')).toBe('gold')
    session?.cancel()
  })

  it('an offer with no max_age and no stepUpMaxAge (code-only) still starts the window', async () => {
    const popup = fakePopup()
    const session = openVerifyPopup({ ...offer, authCodeURL: 'https://idp.example.com/auth?client_id=c&acr_values=gold' }, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    expect(new URL(popup.location.href).searchParams.has('max_age')).toBe(false)
    expect(popup.location.href).toContain('code_challenge=')
    // ...and it completes: nothing about the exchange depends on a maximum age.
    vi.stubGlobal('fetch', vi.fn(() => json(200, { accessToken: stepUpToken('admin@example.com') })))
    message({ data: { code: 'c', state: stateOf(popup), type: STEP_UP_MESSAGE } })
    expect(await session?.done).toEqual({ kind: 'verified' })
  })

  it('SecondFactorRequired at the exchange is the second factor to confirm: and from a window that was itself that round it is the second factor not reported, nothing held', async () => {
    const popup = fakePopup()
    vi.stubGlobal('fetch', vi.fn(() => json(403, { details: { causes: [{ reason: 'SecondFactorRequired' }] }, kind: 'Status' })))
    const first = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    message({ data: { code: 'c', state: stateOf(popup), type: STEP_UP_MESSAGE } })
    expect(await first?.done).toEqual({ kind: 'failed', reason: 'second-factor' })

    resetPopupForTests()
    const again = fakePopup()
    const round = openVerifyPopup(offer, 'gold', AUTHN, depsFor(again), false, true)
    await sent(again)
    message({ data: { code: 'c', state: stateOf(again), type: STEP_UP_MESSAGE } })
    expect(await round?.done).toEqual({ kind: 'failed', reason: 'second-factor-refused' })
  })

  it('a Stale answer to the code of a window that was itself the redo is the administrator\'s: not configured, nothing held', async () => {
    const popup = fakePopup()
    vi.stubGlobal('fetch', vi.fn(() => json(403, { details: { causes: [{ reason: 'StaleAuthentication' }] }, kind: 'Status' })))
    const redo = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup), true)
    await sent(popup)
    message({ data: { code: 'c', state: stateOf(popup), type: STEP_UP_MESSAGE } })
    expect(await redo?.done).toEqual({ kind: 'failed', reason: 'not-configured' })

    resetPopupForTests()
    const first = fakePopup()
    const firstWindow = openVerifyPopup(offer, 'gold', AUTHN, depsFor(first))
    await sent(first)
    message({ data: { code: 'c', state: stateOf(first), type: STEP_UP_MESSAGE } })
    // The FIRST Stale is still the person's redo.
    expect(await firstWindow?.done).toEqual({ kind: 'failed', reason: 'stale' })
  })

  it('keeps the verifier in memory: neither storage holds anything of the trip', async () => {
    const popup = fakePopup()
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    expect(sessionStorage.length).toBe(0)
    expect(JSON.stringify({ ...localStorage })).not.toContain(stateOf(popup))
    session?.cancel()
  })

  it('a blocked window (open returns null) is reported, so the caller can fall back to the redirect', () => {
    expect(openVerifyPopup(offer, 'gold', AUTHN, depsFor(null))).toBeNull()
  })

  it('accepts the code from this origin for its state, posts it with the verifier, holds the credential and closes the window', async () => {
    const popup = fakePopup()
    const fetchMock = vi.fn(() => json(200, { accessToken: stepUpToken('admin@example.com') }))
    vi.stubGlobal('fetch', fetchMock)
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)

    message({ data: { code: 'the-code', state: stateOf(popup), type: STEP_UP_MESSAGE } })
    expect(await session?.done).toEqual({ kind: 'verified' })

    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).toBe(`${AUTHN}/oidc/stepup?name=idp`)
    const headers = init.headers as Record<string, string>
    expect(headers['X-Auth-Code']).toBe('the-code')
    expect(headers['X-Code-Verifier']).toMatch(/^[A-Za-z0-9_-]{43,}$/)
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('valid')
    expect(popup.close).toHaveBeenCalled()
    expect(sessionStorage.length).toBe(0)
  })

  it('IGNORES a message from another origin, with another state, of another type, or without a code', async () => {
    const popup = fakePopup()
    const fetchMock = vi.fn(() => json(200, { accessToken: stepUpToken('admin@example.com') }))
    vi.stubGlobal('fetch', fetchMock)
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    const state = stateOf(popup)

    message({ data: { code: 'c', state, type: STEP_UP_MESSAGE }, origin: 'https://evil.example.com' })
    message({ data: { code: 'c', state: 'stepup.not-the-one', type: STEP_UP_MESSAGE } })
    message({ data: { code: 'c', state, type: 'something-else' } })
    message({ data: 'a string' })
    message({ data: null })
    await Promise.resolve()

    expect(fetchMock).not.toHaveBeenCalled()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    expect(popup.close).not.toHaveBeenCalled()

    // And the window still finishes properly afterwards.
    message({ data: { code: 'c', state, type: STEP_UP_MESSAGE } })
    expect(await session?.done).toEqual({ kind: 'verified' })
  })

  it('takes ONE code per window: a repeated message does nothing', async () => {
    const popup = fakePopup()
    const fetchMock = vi.fn(() => json(200, { accessToken: stepUpToken('admin@example.com') }))
    vi.stubGlobal('fetch', fetchMock)
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    const data = { code: 'c', state: stateOf(popup), type: STEP_UP_MESSAGE }
    message({ data })
    message({ data })
    await session?.done
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a window closed with no message is "closed", and nothing is exchanged', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const popup = fakePopup()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await vi.waitFor(() => { expect(popup.location.href).not.toBe('') })
    Object.assign(popup, { closed: true })
    vi.advanceTimersByTime(1000)
    expect(await session?.done).toEqual({ kind: 'closed' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a window closed during the PKCE step, before it was sent anywhere, is "closed" too', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const popup = fakePopup()
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    // Closed in the same tick as the click: the challenge is not computed yet.
    Object.assign(popup, { closed: true })
    vi.advanceTimersByTime(2000)
    expect(await session?.done).toEqual({ kind: 'closed' })
  })

  it('a message that arrives just after the window closed itself still wins over "closed"', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const popup = fakePopup()
    vi.stubGlobal('fetch', vi.fn(() => json(200, { accessToken: stepUpToken('admin@example.com') })))
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await vi.waitFor(() => { expect(popup.location.href).not.toBe('') })
    // The popup posts and closes; the poll sees the close first, the message lands before the second look.
    Object.assign(popup, { closed: true })
    vi.advanceTimersByTime(600)
    message({ data: { code: 'c', state: stateOf(popup), type: STEP_UP_MESSAGE } })
    vi.advanceTimersByTime(2000)
    expect(await session?.done).toEqual({ kind: 'verified' })
  })

  it('a message from another window (same origin, right state) is not the popup\'s and changes nothing', async () => {
    const popup = fakePopup()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    const state = stateOf(popup)
    message({ data: { code: 'c', state, type: STEP_UP_MESSAGE }, source: {} })
    message({ data: { code: 'c', state, type: STEP_UP_MESSAGE }, source: null })
    expect(fetchMock).not.toHaveBeenCalled()
    session?.cancel()
  })

  it('a verification for ANOTHER account is refused and never held', async () => {
    const popup = fakePopup()
    vi.stubGlobal('fetch', vi.fn(() => json(200, { accessToken: stepUpToken('someone.else@example.com') })))
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    message({ data: { code: 'c', state: stateOf(popup), type: STEP_UP_MESSAGE } })
    expect(await session?.done).toEqual({ kind: 'failed', reason: 'different-person' })
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    expect(credentialStatus('gold', 'someone.else@example.com').state).toBe('none')
  })

  it('a code authn refuses is "refused"; an authn that cannot be reached is "unreachable"', async () => {
    const refusedPopup = fakePopup()
    vi.stubGlobal('fetch', vi.fn(() => json(401, { details: { causes: [{ reason: 'InvalidCredentials' }] }, kind: 'Status' })))
    const refused = openVerifyPopup(offer, 'gold', AUTHN, depsFor(refusedPopup))
    await sent(refusedPopup)
    message({ data: { code: 'c', state: stateOf(refusedPopup), type: STEP_UP_MESSAGE } })
    expect(await refused?.done).toMatchObject({ kind: 'failed' })
    expect(((await refused?.done) as { reason: string }).reason).toBe('refused')

    resetPopupForTests()
    const downPopup = fakePopup()
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('down'))))
    const down = openVerifyPopup(offer, 'gold', AUTHN, depsFor(downPopup))
    await sent(downPopup)
    message({ data: { code: 'c', state: stateOf(downPopup), type: STEP_UP_MESSAGE } })
    expect(await down?.done).toEqual({ kind: 'failed', reason: 'unreachable' })
  })

  it('a blocked account and an ended sign-in are told apart from "refused": no Verify again for either, and the ended sign-in is only named', async () => {
    const blocked = fakePopup()
    vi.stubGlobal('fetch', vi.fn(() => json(403, { details: { causes: [{ reason: 'AccountBlocked' }] }, kind: 'Status' })))
    const blockedSession = openVerifyPopup(offer, 'gold', AUTHN, depsFor(blocked))
    await sent(blocked)
    message({ data: { code: 'c', state: stateOf(blocked), type: STEP_UP_MESSAGE } })
    expect(await blockedSession?.done).toEqual({ kind: 'failed', reason: 'blocked' })

    resetPopupForTests()
    const raised: unknown[] = []
    const listener = (event: Event) => { raised.push((event as CustomEvent).detail) }
    window.addEventListener(SESSION_RESUME_EVENT, listener)
    const unregister = registerSessionResumeSurface()
    try {
      const ended = fakePopup()
      vi.stubGlobal('fetch', vi.fn(() => json(401, { details: { causes: [{ reason: 'SessionEnded' }] }, kind: 'Status' })))
      const endedSession = openVerifyPopup(offer, 'gold', AUTHN, depsFor(ended))
      await sent(ended)
      message({ data: { code: 'c', state: stateOf(ended), type: STEP_UP_MESSAGE } })
      expect(await endedSession?.done).toEqual({ kind: 'failed', reason: 'session-ended' })
      // Named, not acted on: the transport in context decides what happens (stepup/verifyConfirm), so nothing is raised from here.
      expect(raised).toEqual([])
    } finally {
      window.removeEventListener(SESSION_RESUME_EVENT, listener)
      unregister()
      __resetSessionResume()
    }
  })

  it('a callback that carries no code (the provider refused) ends as refused, without an exchange', async () => {
    const popup = fakePopup()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    await sent(popup)
    message({ data: { error: 'access_denied', state: stateOf(popup), type: STEP_UP_MESSAGE } })
    expect(await session?.done).toEqual({ kind: 'failed', reason: 'refused' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('only ONE window at a time: a second open brings the first forward', async () => {
    const popup = fakePopup()
    const deps = depsFor(popup)
    const first = openVerifyPopup(offer, 'gold', AUTHN, deps)
    const second = openVerifyPopup(offer, 'gold', AUTHN, deps)
    expect(second).toBe(first)
    expect(deps.open).toHaveBeenCalledTimes(1)
    expect(popup.focus).toHaveBeenCalled()
    first?.cancel()
    expect(await first?.done).toEqual({ kind: 'closed' })
  })

  it('cancel closes the window and ends it', async () => {
    const popup = fakePopup()
    const session = openVerifyPopup(offer, 'gold', AUTHN, depsFor(popup))
    session?.cancel()
    expect(popup.close).toHaveBeenCalled()
    expect(await session?.done).toEqual({ kind: 'closed' })
  })
})
