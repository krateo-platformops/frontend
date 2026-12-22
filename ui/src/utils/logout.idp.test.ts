import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { idpLogoutUrl, IDP_LOGOUT_KEY, rememberIdpLogout } from './idpLogout'
import { __resetLogoutGuards, forceLogout, signOut } from './logout'

// The node test env has no DOM: stub only the surface signOut touches.
const store = new Map<string, string>()
let replaced: string[] = []
const ORIGIN = 'https://cmp.example.com'

beforeEach(() => {
  store.clear()
  replaced = []
  __resetLogoutGuards()
  vi.stubGlobal('localStorage', {
    clear: () => { store.clear() },
    getItem: (key: string) => store.get(key) ?? null,
    removeItem: (key: string) => { store.delete(key) },
    setItem: (key: string, value: string) => { store.set(key, value) },
  })
  vi.stubGlobal('sessionStorage', { clear: () => { /* none */ } })
  vi.stubGlobal('document', { cookie: '' })
  vi.stubGlobal('window', {
    location: { origin: ORIGIN, pathname: '/logout', replace: (to: string) => { replaced.push(to) } },
  })
})

afterEach(() => { vi.unstubAllGlobals() })

const OIDC = { clientID: 'krateo-portal', endSessionURL: 'https://idp.example.com/realms/k/protocol/openid-connect/logout' }

describe('idpLogoutUrl', () => {
  it('names the client and sends the provider back to the portal login', () => {
    const url = new URL(idpLogoutUrl(OIDC, ORIGIN, '/login') ?? '')
    expect(`${url.origin}${url.pathname}`).toBe(OIDC.endSessionURL)
    expect(url.searchParams.get('client_id')).toBe('krateo-portal')
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe(`${ORIGIN}/login`)
  })

  it('never puts an id_token_hint or anything of ours in the URL', () => {
    const url = new URL(idpLogoutUrl(OIDC, ORIGIN, '/login') ?? '')
    expect([...url.searchParams.keys()].sort()).toEqual(['client_id', 'post_logout_redirect_uri'])
  })

  it('keeps a query the provider address already carries', () => {
    const url = new URL(idpLogoutUrl({ ...OIDC, endSessionURL: 'https://idp.example.com/logout?tenant=a' }, ORIGIN, '/login') ?? '')
    expect(url.searchParams.get('tenant')).toBe('a')
    expect(url.searchParams.get('client_id')).toBe('krateo-portal')
  })

  it('is null with nothing stored (basic, ldap, an authn without the field)', () => {
    expect(idpLogoutUrl(null, ORIGIN, '/login')).toBeNull()
  })

  it.each([`${'java'}script:alert(1)`, 'not a url', '/relative'])('is null for an address that is not http(s): %s', (bad) => {
    expect(idpLogoutUrl({ ...OIDC, endSessionURL: bad }, ORIGIN, '/login')).toBeNull()
  })
})

describe('rememberIdpLogout', () => {
  it('stores an OIDC entry that carries both extensions', () => {
    rememberIdpLogout({ authCodeURL: 'x', ...OIDC })
    expect(JSON.parse(store.get(IDP_LOGOUT_KEY) ?? 'null')).toEqual(OIDC)
  })

  it('does not store half of it: an endpoint with no client_id has nothing to send', () => {
    rememberIdpLogout({ endSessionURL: OIDC.endSessionURL })
    expect(store.has(IDP_LOGOUT_KEY)).toBe(false)
  })

  it('a later sign-in without the extensions (basic, ldap) removes the earlier provider', () => {
    rememberIdpLogout(OIDC)
    rememberIdpLogout(undefined)
    expect(store.has(IDP_LOGOUT_KEY)).toBe(false)
  })
})

describe('signOut', () => {
  it('OIDC: wipes the client session, then leaves through the provider', async () => {
    rememberIdpLogout(OIDC)
    store.set('K_user', '{}')
    // The sign-in attempt's own keys are what a sign-out must not leave: the state, its verifier, and the mark of an automatic round.
    store.set('KrateoSL', 's')
    store.set('KrateoSLV', 'v')
    store.set('KrateoSLAuto', 's')
    await signOut('/login')
    // Nothing of the session or of a sign-in attempt stays. The one thing left is the mark that a sign-out happened (written after the wipe, on purpose:
    // a return from the provider that this browser did not start must not sign the person straight back in).
    expect([...store.keys()]).toEqual(['KrateoSignedOut'])
    expect(replaced).toHaveLength(1)
    const url = new URL(replaced[0])
    expect(url.origin).toBe('https://idp.example.com')
    expect(url.searchParams.get('post_logout_redirect_uri')).toBe(`${ORIGIN}/login`)
  })

  it('basic / ldap: straight to /login, as before', async () => {
    store.set('K_user', '{}')
    await signOut('/login')
    expect(replaced).toEqual(['/login'])
  })

  it('still leaves when the cleanup step throws', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await signOut('/login', () => Promise.reject(new Error('boom')))
    expect(replaced).toEqual(['/login'])
  })

  it('the /logout recovery route and the session prompt use the same path (forceLogout, force)', async () => {
    rememberIdpLogout(OIDC)
    await forceLogout('/login', { force: true })
    expect(new URL(replaced[0]).searchParams.get('client_id')).toBe('krateo-portal')
  })
})
