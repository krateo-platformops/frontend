// @vitest-environment jsdom
/**
 * Ending the identity provider's session at sign-out (authn#284), against authn's printed answers. What these tests fix:
 *  - WITHOUT the two extensions (or with one alone) the sign-out is exactly today's: nothing recorded, the provider's own address, and no call
 *    but `POST /logout`;
 *  - WITH both, after a confirmed end, the browser goes to the `prompt=none` address with a state of this trip and a PKCE challenge;
 *  - the return: `ended` and `none` go to the sign-in page, everything else to the provider's own page, a return that is not this trip's
 *    signs nobody in, and the ended token is gone once read.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { idpLogoutUrl, providerSignOutOf, readIdpLogout, rememberIdpLogout } from './idpLogout'
import { __resetLogoutGuards, signOut } from './logout'
import { finishProviderSignOut, isSignOutState, PROVIDER_SIGN_OUT_KEY, PROVIDER_SIGN_OUT_LIMIT_MS, startProviderSignOut } from './providerSignOut'
import { __resetSessionEnding } from './sessionEnding'

const PROVIDER = 'https://keycloak.example/realms/example/protocol/openid-connect'
const SIGN_OUT_ADDRESS = `${PROVIDER}/auth?client_id=portal&prompt=none&redirect_uri=https%3A%2F%2Fportal.example%2Fauth%3Fkind%3Doidc&response_mode=query&response_type=code&scope=openid+email+profile&state=authn-own-state`
const EXTENSIONS = { clientID: 'portal', endSessionURL: `${PROVIDER}/logout`, signOutAuthCodeURL: SIGN_OUT_ADDRESS, signOutPath: '/oidc/logout' }
const SIGN_OUT = { address: SIGN_OUT_ADDRESS, name: 'keycloak', path: '/oidc/logout' }
const PROVIDER_PAGE = `${PROVIDER}/logout?client_id=portal&post_logout_redirect_uri=https%3A%2F%2Fportal.test%2Flogin`
const ADA = { accessToken: 'ada-token', groups: [], user: { avatarURL: '', displayName: 'Ada Lovelace', username: 'ada' } }

let replaced: string[] = []
const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status })
const status = (reason: string, code: number) => ({ apiVersion: 'v1', code, details: { causes: [{ message: reason, reason }] }, kind: 'Status', message: reason, reason: 'Forbidden', status: 'Failure' })

beforeEach(() => {
  replaced = []
  __resetLogoutGuards()
  localStorage.clear()
  sessionStorage.clear()
  localStorage.setItem('K_user', JSON.stringify(ADA))
  vi.stubGlobal('location', { ...window.location, origin: 'https://portal.test', pathname: '/', replace: (to: string) => { replaced.push(to) } })
})
afterEach(() => {
  __resetSessionEnding()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

describe('what is kept from /strategies', () => {
  it('keeps the trip only when BOTH extensions are there, with the entry name', () => {
    expect(providerSignOutOf(EXTENSIONS, 'keycloak')).toEqual(SIGN_OUT)
    expect(providerSignOutOf({ ...EXTENSIONS, signOutPath: undefined }, 'keycloak')).toBeNull()
    expect(providerSignOutOf({ ...EXTENSIONS, signOutAuthCodeURL: undefined }, 'keycloak')).toBeNull()
    expect(providerSignOutOf({ ...EXTENSIONS, signOutAuthCodeURL: '' }, 'keycloak')).toBeNull()
    expect(providerSignOutOf({ ...EXTENSIONS, signOutPath: 'oidc/logout' }, 'keycloak')).toBeNull()
    expect(providerSignOutOf(EXTENSIONS, undefined)).toBeNull()
  })

  it('an entry with one of the two behaves as an entry with neither: the provider’s address is kept, no trip', () => {
    rememberIdpLogout({ ...EXTENSIONS, signOutPath: undefined }, 'keycloak')
    expect(readIdpLogout()).toEqual({ clientID: 'portal', endSessionURL: EXTENSIONS.endSessionURL })
    rememberIdpLogout(EXTENSIONS, 'keycloak')
    expect(readIdpLogout()?.signOut).toEqual(SIGN_OUT)
  })
})

describe('sign-out against today’s authn (no sign-out extensions): exactly what it was', () => {
  it('leaves through the provider’s own address after the one POST /logout, records no trip and calls nothing else', async () => {
    rememberIdpLogout({ clientID: 'portal', endSessionURL: `${PROVIDER}/logout` }, 'keycloak')
    const fetchMock = vi.fn((_url: string) => Promise.resolve(json(200, { ended: true })))
    vi.stubGlobal('fetch', fetchMock)
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(replaced).toEqual([PROVIDER_PAGE])
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['https://authn.test/logout'])
    expect(sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY)).toBeNull()
  })

  it('a password session (nothing remembered) goes to the sign-in page', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(200, { ended: true }))))
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(replaced).toEqual(['/login'])
  })
})

describe('sign-out with the provider part switched on', () => {
  it('after a confirmed end, the browser goes to the prompt=none address with its own state and a PKCE challenge, and the ended token is kept for the return only', async () => {
    rememberIdpLogout(EXTENSIONS, 'keycloak')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(200, { ended: true }))))
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(replaced).toHaveLength(1)
    const url = new URL(replaced[0])
    expect(`${url.origin}${url.pathname}`).toBe(`${PROVIDER}/auth`)
    expect(url.searchParams.get('prompt')).toBe('none')
    expect(url.searchParams.get('code_challenge_method')).toBe('S256')
    expect(url.searchParams.get('code_challenge')).toMatch(/^[\w-]{43}$/)
    const state = url.searchParams.get('state')
    expect(isSignOutState(state)).toBe(true)
    expect(state).not.toBe('authn-own-state')
    const record = JSON.parse(sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY) ?? 'null') as Record<string, string>
    expect(record).toMatchObject({ endSession: PROVIDER_PAGE, name: 'keycloak', path: '/oidc/logout', state, token: 'ada-token' })
    // Nothing of the person in local storage; the token is in this tab's session storage only.
    expect(localStorage.getItem('K_user')).toBeNull()
  })

  it.each([401, 403, 404, 500])('/logout answered %i: no trip, the sign-out leaves as before', async (code) => {
    rememberIdpLogout(EXTENSIONS, 'keycloak')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(code, {}))))
    await signOut('/login', undefined, { authnBase: 'https://authn.test' })
    expect(replaced).toEqual([PROVIDER_PAGE])
    expect(sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY)).toBeNull()
  })
})

describe('the return of the trip', () => {
  const begin = async () => {
    const address = await startProviderSignOut(SIGN_OUT, 'ended-token', PROVIDER_PAGE)
    const state = new URL(address ?? '').searchParams.get('state')

    return { state, verifier: (JSON.parse(sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY) ?? '{}') as { verifier: string }).verifier }
  }

  it('sends authn the ended token, the code and the verifier, with the entry’s name', async () => {
    const { state, verifier } = await begin()
    const fetchMock = vi.fn((_url: string, _init: RequestInit) => Promise.resolve(json(200, { provider: 'ended', scope: 'session' })))
    vi.stubGlobal('fetch', fetchMock)
    expect(await finishProviderSignOut({ code: 'provider-code', error: null, state }, 'https://authn.test')).toBe('/login')
    const [[url, init]] = fetchMock.mock.calls
    expect(url).toBe('https://authn.test/oidc/logout?name=keycloak')
    expect(init.method).toBe('POST')
    expect(init.headers).toEqual({ Authorization: 'Bearer ended-token', 'X-Auth-Code': 'provider-code', 'X-Code-Verifier': verifier })
    expect(sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY)).toBeNull()
  })

  it.each([
    ['ended, whatever scope says', { provider: 'ended', scope: 'something-new' }, '/login'],
    ['none', { provider: 'none' }, '/login'],
    ['unconfirmed', { provider: 'unconfirmed' }, PROVIDER_PAGE],
    ['a value nobody knows', { provider: 'maybe' }, PROVIDER_PAGE],
    ['no body', null, PROVIDER_PAGE],
  ])('200 %s', async (_name, body, expected) => {
    const { state } = await begin()
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(200, body))))
    expect(await finishProviderSignOut({ code: 'c', error: null, state }, 'https://authn.test')).toBe(expected)
  })

  it.each([
    [401, 'TokenExpired'], [403, 'NotAPerson'], [403, 'ProviderSignOutNotEnabled'], [400, 'MissingCodeVerifier'], [404, 'OIDCConfigNotFound'], [500, 'OIDCDiscoveryFailed'], [502, 'anything'],
  ])('%i %s goes to the provider’s own page', async (code, reason) => {
    const { state } = await begin()
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(code, status(reason, code)))))
    expect(await finishProviderSignOut({ code: 'c', error: null, state }, 'https://authn.test')).toBe(PROVIDER_PAGE)
  })

  it('no answer within seven seconds is unconfirmed', async () => {
    vi.useFakeTimers()
    const { state } = await begin()
    vi.stubGlobal('fetch', vi.fn((_url: string, init: RequestInit) => new Promise<Response>((_resolve, reject) => {
      init.signal?.addEventListener('abort', () => { reject(new DOMException('aborted', 'AbortError')) })
    })))
    const result = finishProviderSignOut({ code: 'c', error: null, state }, 'https://authn.test')
    await vi.advanceTimersByTimeAsync(PROVIDER_SIGN_OUT_LIMIT_MS)
    expect(await result).toBe(PROVIDER_PAGE)
  })

  it('login_required is the normal answer: the sign-in page, and authn is not called', async () => {
    const { state } = await begin()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await finishProviderSignOut({ error: 'login_required', state }, 'https://authn.test')).toBe('/login')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('any other provider error goes to the provider’s own page', async () => {
    const { state } = await begin()
    expect(await finishProviderSignOut({ error: 'server_error', state }, 'https://authn.test')).toBe(PROVIDER_PAGE)
  })

  it('a state that is not this trip’s signs nobody in and calls nothing; the record is spent', async () => {
    await begin()
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await finishProviderSignOut({ code: 'c', error: null, state: `${'krateo-so-'}someone-elses` }, 'https://authn.test')).toBe('/login')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY)).toBeNull()
  })

  it('a return with no record (a reload, a copied link) goes to the sign-in page and calls nothing', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    expect(await finishProviderSignOut({ code: 'c', error: null, state: 'krateo-so-x' }, 'https://authn.test')).toBe('/login')
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('with no provider page of its own, every unconfirmed end goes to the sign-in page', async () => {
    const address = await startProviderSignOut(SIGN_OUT, 'ended-token', null)
    const state = new URL(address ?? '').searchParams.get('state')
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(json(500, {}))))
    expect(await finishProviderSignOut({ code: 'c', error: null, state }, 'https://authn.test')).toBe('/login')
  })

  it('an address that is not http(s) starts no trip', async () => {
    expect(await startProviderSignOut({ ...SIGN_OUT, address: 'data:text/html,x' }, 't', null)).toBeNull()
    expect(sessionStorage.getItem(PROVIDER_SIGN_OUT_KEY)).toBeNull()
  })
})

describe('the provider’s own address is unchanged by this', () => {
  it('idpLogoutUrl still builds the end-session request', () => {
    expect(idpLogoutUrl({ clientID: 'portal', endSessionURL: `${PROVIDER}/logout` }, 'https://portal.test', '/login')).toBe(PROVIDER_PAGE)
  })
})
