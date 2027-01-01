// @vitest-environment jsdom
/**
 * The sign-in service is busy when the browser comes back from the identity provider: the page says so, and "Try again" (locked for as
 * long as the service asked) starts the sign-in from the beginning. The code is never sent twice, and the page the person wanted is kept.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SESSION_RESUME_NEXT_KEY } from '../../utils/nextPath'

import Auth from './Auth'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
const catchError = vi.fn()
vi.mock('../../hooks/useCatchError', () => ({ default: () => ({ catchError }) }))
const start = vi.fn((..._args: unknown[]) => Promise.resolve(true))
vi.mock('../Login/SocialLogin/SocialLogin', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  startSocialSignIn: (...args: unknown[]) => start(...args),
}))

const KEYCLOAK = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth', secondFactorAuthCodeURL: 'https://idp.test/authorize?client_id=x&acr_values=2' },
  kind: 'oidc',
  name: 'keycloak',
  path: '/oidc/login',
}
const RAW = 'raw text of the service'
const addressOf = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

const comeBack = (reason: string, retryAfter?: string) => {
  const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(addressOf(input).endsWith('/strategies')
    ? new Response(JSON.stringify([KEYCLOAK]), { status: 200 })
    : new Response(JSON.stringify({ details: { causes: [{ message: RAW, reason }] }, message: RAW }), { headers: retryAfter === undefined ? {} : { 'Retry-After': retryAfter }, status: 503 })))
  vi.stubGlobal('fetch', fetchMock)
  render(
    <MemoryRouter initialEntries={['/auth?code=the-code&state=the-state&kind=oidc']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}><Auth /></QueryClientProvider>
    </MemoryRouter>,
  )
  return () => fetchMock.mock.calls.filter(([input]) => addressOf(input).includes('/oidc/login')).length
}
const tryAgain = () => screen.findByRole<HTMLButtonElement>('button', { name: 'Try again' })

beforeEach(() => {
  catchError.mockClear()
  start.mockClear()
  localStorage.clear()
  localStorage.setItem('KrateoSL', 'the-state')
  localStorage.setItem(SESSION_RESUME_NEXT_KEY, '/orders')
  vi.spyOn(Math, 'random').mockReturnValue(0)
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('a busy sign-in on the way back from the provider', () => {
  it('waits as long as the service asked, sends nothing by itself, then starts from the beginning with the wanted page kept', async () => {
    const exchanges = comeBack('SignInLimitReached', '1')
    expect((await tryAgain()).disabled).toBe(true)
    expect(screen.getByText('Too many people are signing in right now. Try again in a few seconds.')).toBeTruthy()
    expect(screen.getByText('Sign-in not completed')).toBeTruthy()
    expect(screen.getByText('You can try again in 1 second.')).toBeTruthy()
    expect(document.body.textContent).not.toContain(RAW)
    expect(catchError).not.toHaveBeenCalled()

    await waitFor(async () => { expect((await tryAgain()).disabled).toBe(false) }, { timeout: 3000 })
    expect(start).not.toHaveBeenCalled()
    expect(exchanges()).toBe(1)

    fireEvent.click(await tryAgain())
    expect(start).toHaveBeenCalledTimes(1)
    expect(start).toHaveBeenCalledWith({ address: KEYCLOAK.extensions.authCodeURL, authnBase: 'http://authn.test', kind: 'oidc' })
    expect(exchanges(), 'the code is not sent a second time').toBe(1)
    expect(localStorage.getItem(SESSION_RESUME_NEXT_KEY)).toBe('/orders')
  })

  it('busy on the second round: the beginning is the first address, not the second factor\'s', async () => {
    localStorage.setItem('KrateoSL2', 'the-state')
    comeBack('SignerTimeout')
    const button = await tryAgain()
    expect(screen.getByText(/couldn’t finish your sign-in in time/)).toBeTruthy()
    // No Retry-After: active at once.
    expect(button.disabled).toBe(false)
    fireEvent.click(button)
    expect(start).toHaveBeenCalledWith({ address: KEYCLOAK.extensions.authCodeURL, authnBase: 'http://authn.test', kind: 'oidc' })
  })
})
