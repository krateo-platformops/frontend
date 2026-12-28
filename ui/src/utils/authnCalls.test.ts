// @vitest-environment jsdom
/**
 * Every call the app makes to authn, against authn's own OpenAPI document (0.103.0, copied beside this test): the method and the
 * path of each one exist there. The LDAP sign-in was sent as a GET with a header for months while authn takes a POST with a body,
 * and the tests answered it themselves.
 *
 * Each call is made by the function that makes it in the app. A new call to authn belongs in this list; the last test fails until
 * a new file that addresses authn is in it.
 */
import { readdirSync, readFileSync } from 'node:fs'
import path from 'node:path'

import { afterEach, describe, expect, it, vi } from 'vitest'

import { exchangeStepUpCode } from '../stepup/stepUpFlow'
import { createExchangeToken } from '../transport/exchangeToken'

import document from './__fixtures__/authn-openapi-0.103.0.json'
import { credentialRequestOf } from './credentialRequest'
import { endSessionEverywhere } from './endSession'
import { finishProviderSignOut, PROVIDER_SIGN_OUT_KEY } from './providerSignOut'
import { exchangeAuthorizationCode } from './socialExchange'
import { credentialLoginUrlOf, fetchStrategies } from './strategies'

const BASE = 'http://authn.test'
const { paths }: { paths: Record<string, Record<string, unknown>> } = document

const sent: string[] = []
const record = (input: RequestInfo | URL, init?: RequestInit) => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  sent.push(`${(init?.method ?? 'GET').toUpperCase()} ${url.pathname}`)
  return Promise.resolve(new Response('[]', { headers: { 'Content-Type': 'application/json' }, status: 200 }))
}
const documented = (call: string): boolean => {
  const [method, address] = call.split(' ')
  return Boolean(paths[address]?.[method.toLowerCase()])
}

/** The calls made while `run` runs. A function that goes on to read the made-up answer may refuse it: only the request matters here. */
const callsOf = async (run: () => unknown): Promise<string[]> => {
  sent.length = 0
  vi.stubGlobal('fetch', vi.fn(record))
  try { await run() } catch { /* the answer is made up */ }
  return [...sent]
}

const credential = (kind: 'basic' | 'ldap') => {
  // What authn's /strategies says of the two methods.
  const method = { graphics: { backgroundColor: '', displayName: '', icon: '', textColor: '' }, kind, name: 'corp', path: `/${kind}/login` }
  const target = credentialLoginUrlOf(BASE, method)
  if (!target.ok) { throw new Error(target.reason) }
  const built = credentialRequestOf(method, target.url, { password: 'p', username: 'u' })
  if (!built.ok) { throw new Error(built.reason) }
  return fetch(built.request.url, built.request.init)
}

afterEach(() => {
  vi.unstubAllGlobals()
  sessionStorage.clear()
})

describe('the calls to authn exist in authn’s OpenAPI document', () => {
  const cases: [string, string, () => unknown][] = [
    ['the sign-in methods', 'GET /strategies', () => fetchStrategies(`${BASE}/strategies`)],
    ['basic sign-in', 'GET /basic/login', () => credential('basic')],
    ['ldap sign-in', 'POST /ldap/login', () => credential('ldap')],
    ['the OIDC code exchange', 'GET /oidc/login', () => exchangeAuthorizationCode(BASE, { code: 'c', name: 'n', url: '/oidc/login' })],
    ['the OAuth code exchange', 'GET /oauth/login', () => exchangeAuthorizationCode(BASE, { code: 'c', name: 'n', url: '/oauth/login' })],
    ['the step-up code exchange', 'POST /oidc/stepup', () => exchangeStepUpCode({ acr: 'a', authnBase: BASE, code: 'c', offer: { name: 'n', ok: true, path: '/oidc/stepup' } as never, sessionUsername: 'u', verifier: null })],
    ['the token exchange', 'POST /exchange', () => createExchangeToken(BASE, record)('audience', 'token')],
    ['the end of the session', 'POST /logout', () => endSessionEverywhere(BASE, { fetch: record, token: () => 'token', wait: () => Promise.resolve() })],
    ['the end of the provider’s session', 'POST /oidc/logout', () => {
      sessionStorage.setItem(PROVIDER_SIGN_OUT_KEY, JSON.stringify({ endSession: null, name: 'n', path: '/oidc/logout', state: 's', token: 't', verifier: 'v' }))
      return finishProviderSignOut({ code: 'c', error: null, state: 's' }, BASE)
    }],
  ]

  it.each(cases)('%s', async (_what, call, run) => {
    const calls = await callsOf(run)
    expect(calls[0]).toBe(call)
    expect(calls.filter((one) => !documented(one))).toEqual([])
  })

  it('CONTROL: the document refuses a GET of the ldap sign-in', () => {
    expect(documented('GET /ldap/login')).toBe(false)
  })

  it('no file addresses authn that is not covered above, and none names a route served only inside the cluster', () => {
    const src = path.join(__dirname, '..')
    const sources = readdirSync(src, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
      .map((entry) => path.join(entry.parentPath, entry.name))
    const addressing = sources
      .filter((file) => /\$\{(authnBase|authnBaseUrl|authBaseUrl|config!?\??\.api\.AUTHN_API_BASE_URL)\}/.test(readFileSync(file, 'utf8')))
      .map((file) => path.relative(src, file)).sort()
    expect(addressing).toEqual([
      'components/SessionResume/SessionResumeModal.tsx',
      'pages/Auth/Auth.tsx',
      'pages/Login/Login.tsx',
      'stepup/stepUpFlow.ts',
      'transport/exchangeToken.ts',
      'utils/endSession.ts',
      'utils/providerSignOut.ts',
      'utils/socialExchange.ts',
    ])
    const inside = sources.filter((file) => /(authnBase|authnBaseUrl|authBaseUrl|AUTHN_API_BASE_URL)\}?\/(usernames|sessions|delegate)/.test(readFileSync(file, 'utf8')))
    expect(inside).toEqual([])
  })
})
