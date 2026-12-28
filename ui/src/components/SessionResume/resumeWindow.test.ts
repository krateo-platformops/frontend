// @vitest-environment jsdom
/**
 * The session dialog's sign-in window (resumeWindow.ts): what it accepts back, what it exchanges and how, how it ends, and what it leaves
 * behind. The window itself is a stand-in with the members the module uses; the exchange is the real one against a stubbed `fetch`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { AuthModeType } from '../../pages/Login/Login.types'
import { cancelVerifyPopup } from '../../stepup/popupVerify'

import { openResumeWindow, RESUME_MESSAGE, RESUME_STATE_PREFIX, type ResumeDeps, type ResumeOutcome, resetResumeWindowForTests } from './resumeWindow'

vi.mock('../../pages/Login/SocialLogin/SocialLogin', () => ({
  codeChallengeOf: vi.fn(() => Promise.resolve('the-challenge')),
  newCodeVerifier: () => 'the-verifier',
  newSocialLoginState: () => 'abc123',
  socialLoginURL: (address: string, state: string, challenge: string | null) => `${address}&state=${state}&code_challenge=${challenge ?? ''}`,
  usesPkce: vi.fn(() => Promise.resolve(true)),
}))
vi.mock('../../stepup/popupVerify', () => ({ cancelVerifyPopup: vi.fn() }))

const ORIGIN = 'http://localhost:3000'
const TOKEN = 'secret-access-token-9f3a'
const METHOD: AuthModeType = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: `${ORIGIN}/auth` },
  kind: 'oidc',
  name: 'sso',
  path: '/oidc/grant',
}
const LOGIN = { accessToken: TOKEN, data: null, groups: [], user: { avatarURL: '', displayName: 'Jordan', username: 'jordan' } }

interface FakeWindow {
  close: ReturnType<typeof vi.fn>
  closed: boolean
  focus: ReturnType<typeof vi.fn>
  location: { href: string }
}
const fakeWindow = (): FakeWindow => ({ close: vi.fn(), closed: false, focus: vi.fn(), location: { href: '' } })

const depsFor = (popup: FakeWindow | null): ResumeDeps & { open: ReturnType<typeof vi.fn> } => ({ open: vi.fn(() => popup as unknown as Window | null), origin: ORIGIN })

/** A message as the callback page sends it: from `source`, at `origin`. */
const send = (popup: FakeWindow, data: unknown, origin = ORIGIN, source: unknown = popup) => {
  const event = new MessageEvent('message', { data, origin })
  Object.defineProperty(event, 'source', { value: source })
  window.dispatchEvent(event)
}
const returned = (state: string, code = 'the-code') => ({ code, state, type: RESUME_MESSAGE })

const storageSnapshot = () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }])

type FetchFn = (address: string, init?: { headers: Record<string, string> }) => Promise<Response>
let fetchMock: ReturnType<typeof vi.fn<FetchFn>>
const answer = (status: number, body: unknown) => {
  fetchMock.mockImplementation(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
}

/** Opens, waits for the window to be sent to the provider, and gives its state. */
const openAndWait = async (popup: FakeWindow) => {
  const session = openResumeWindow(METHOD, 'http://authn.test', depsFor(popup))!
  await vi.waitFor(() => { expect(popup.location.href).toContain('state=') })
  const state = new URL(popup.location.href).searchParams.get('state')!
  return { session, state }
}

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  fetchMock = vi.fn<FetchFn>()
  vi.stubGlobal('fetch', fetchMock)
  vi.mocked(cancelVerifyPopup).mockClear()
})

afterEach(() => {
  resetResumeWindowForTests()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('opening the sign-in window', () => {
  it('a browser that refuses the window gives null, and nothing is left listening', () => {
    expect(openResumeWindow(METHOD, 'http://authn.test', depsFor(null))).toBeNull()
    expect(openResumeWindow(METHOD, 'http://authn.test', depsFor(null))).toBeNull()
  })

  it('opens the window first, then sends it to the provider with its own state prefix and the challenge', async () => {
    const popup = fakeWindow()
    const deps = depsFor(popup)
    openResumeWindow(METHOD, 'http://authn.test', deps)
    expect(deps.open).toHaveBeenCalledWith('', 'krateo-resume', expect.stringContaining('popup=yes'))
    await vi.waitFor(() => { expect(popup.location.href).toContain('state=') })
    expect(popup.location.href).toContain(`state=${RESUME_STATE_PREFIX}abc123`)
    expect(popup.location.href).toContain('code_challenge=the-challenge')
  })

  it('a second call while one window is open brings it forward and opens no other', () => {
    const popup = fakeWindow()
    const deps = depsFor(popup)
    const first = openResumeWindow(METHOD, 'http://authn.test', deps)
    const second = openResumeWindow(METHOD, 'http://authn.test', deps)
    expect(second).toBe(first)
    expect(deps.open).toHaveBeenCalledTimes(1)
    expect(popup.focus).toHaveBeenCalled()
  })

  it('a step-up window left open is closed first: the sign-in goes first', () => {
    openResumeWindow(METHOD, 'http://authn.test', depsFor(fakeWindow()))
    expect(cancelVerifyPopup).toHaveBeenCalledTimes(1)
  })

  it('a strategy with no authorization address is unavailable, and its window is closed', async () => {
    const popup = fakeWindow()
    const session = openResumeWindow({ ...METHOD, extensions: undefined }, 'http://authn.test', depsFor(popup))!
    expect(await session.done).toEqual({ kind: 'unavailable' })
    expect(popup.close).toHaveBeenCalled()
  })
})

describe('what is accepted back from the window', () => {
  it('only this origin, only this window, only the state it sent: anything else changes nothing', async () => {
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    let settled: ResumeOutcome | null = null
    void session.done.then((outcome) => { settled = outcome })
    send(popup, returned(state), 'http://evil.test')
    send(popup, returned(state), ORIGIN, fakeWindow())
    send(popup, returned('resume.other'))
    send(popup, { code: 'c', state, type: 'krateo-stepup' })
    await Promise.resolve()
    expect(settled).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(popup.close).not.toHaveBeenCalled()
    session.cancel()
  })

  it('a good message is used ONCE: the code is exchanged with the verifier, and a second message with the same state finds nothing', async () => {
    answer(200, LOGIN)
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    send(popup, returned(state))
    send(popup, returned(state, 'another-code'))
    expect(await session.done).toEqual({ kind: 'signed-in', login: LOGIN })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [address, init] = fetchMock.mock.calls[0] as [string, { headers: Record<string, string> }]
    expect(address).toBe('http://authn.test/oidc/grant?name=sso')
    expect(init.headers).toEqual({ 'X-Auth-Code': 'the-code', 'X-Code-Verifier': 'the-verifier' })
    expect(popup.close).toHaveBeenCalled()
  })

  it('a provider error or a message with no code ends as failed and the window is closed', async () => {
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    send(popup, { error: 'access_denied', state, type: RESUME_MESSAGE })
    expect(await session.done).toEqual({ kind: 'failed' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(popup.close).toHaveBeenCalled()
  })
})

describe('how it ends without a session', () => {
  it('a refused code is failed, with no status shown', async () => {
    answer(401, { code: 401, kind: 'Status' })
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    send(popup, returned(state))
    expect(await session.done).toEqual({ kind: 'failed' })
  })

  it('an answer that is not a session is failed', async () => {
    answer(200, ['not', 'a', 'session'])
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    send(popup, returned(state))
    expect(await session.done).toEqual({ kind: 'failed' })
  })

  it('a sign-in that asks for a second step does not finish here, and leaves nothing behind', async () => {
    answer(403, { code: 403, details: { causes: [{ reason: 'SecondFactorRequired' }] }, kind: 'Status' })
    const before = storageSnapshot()
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    send(popup, returned(state))
    expect(await session.done).toEqual({ kind: 'second-step' })
    expect(popup.close).toHaveBeenCalled()
    // No stored state or verifier, no listener (a late message does nothing), and a new window can be opened.
    expect(storageSnapshot()).toBe(before)
    send(popup, returned(state, 'late'))
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const next = fakeWindow()
    const deps = depsFor(next)
    expect(openResumeWindow(METHOD, 'http://authn.test', deps)).not.toBeNull()
    expect(deps.open).toHaveBeenCalledTimes(1)
  })

  it('a window closed before it answered is closed, believed only when seen on two polls', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    const popup = fakeWindow()
    const session = openResumeWindow(METHOD, 'http://authn.test', depsFor(popup))!
    let outcome: ResumeOutcome | null = null
    void session.done.then((value) => { outcome = value })
    popup.closed = true
    await vi.advanceTimersByTimeAsync(500)
    expect(outcome).toBeNull()
    await vi.advanceTimersByTimeAsync(500)
    expect(outcome).toEqual({ kind: 'closed' })
  })

  it('a window that closes itself right after it posted is not "closed": the exchange goes on', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval'] })
    answer(200, LOGIN)
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    send(popup, returned(state))
    popup.closed = true
    await vi.advanceTimersByTimeAsync(2000)
    expect(await session.done).toEqual({ kind: 'signed-in', login: LOGIN })
  })

  it('cancel closes the window and settles closed', async () => {
    const popup = fakeWindow()
    const { session } = await openAndWait(popup)
    session.cancel()
    expect(await session.done).toEqual({ kind: 'closed' })
    expect(popup.close).toHaveBeenCalled()
  })
})

describe('what the flow leaves where', () => {
  it('writes nothing to any storage, and the token is in no address of the window and in no message', async () => {
    answer(200, LOGIN)
    const before = storageSnapshot()
    const log = vi.spyOn(console, 'log')
    const warn = vi.spyOn(console, 'warn')
    const error = vi.spyOn(console, 'error')
    const popup = fakeWindow()
    const { session, state } = await openAndWait(popup)
    // The verifier and the state are in memory only.
    expect(storageSnapshot()).toBe(before)
    const message = returned(state)
    send(popup, message)
    expect(await session.done).toEqual({ kind: 'signed-in', login: LOGIN })
    expect(storageSnapshot()).toBe(before)
    // The only things that went through the window: its address (state, challenge, never the verifier) and the message it sent (code, state).
    expect(popup.location.href).not.toContain(TOKEN)
    expect(popup.location.href).not.toContain('the-verifier')
    expect(JSON.stringify(message)).not.toContain(TOKEN)
    for (const spy of [log, warn, error]) { expect(JSON.stringify(spy.mock.calls)).not.toContain(TOKEN) }
    // Every request went to authn with the code and the verifier in headers, none in an address.
    for (const [address] of fetchMock.mock.calls as [string][]) { expect(address).not.toMatch(/the-code|the-verifier/) }
  })
})
