// @vitest-environment jsdom
/**
 * /auth opened with nothing from the identity provider: no code, no error, no state.
 *
 * That is nobody's failed sign-in. The link in an account e-mail ("Continue to sign in" after setting a password) names this page as
 * its return address, so the person arrived here by pressing a button that said "sign in", and used to read "There is no sign-in to
 * finish here ... Start the sign-in again" for it. It goes to the sign-in page now, replacing this one so Back does not return to it,
 * with a `?next=` kept through the same sanitizer as everywhere. Everything else stays as it was: an error from the provider and a state
 * with no code (a real trip that came back empty) keep this page; a code with no state of ours starts ONE fresh sign-in when exactly one
 * strategy of its kind can be started, and otherwise keeps this page with its way to start again. The code is exchanged in neither case.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation, useNavigationType } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Auth from './Auth'

const start = vi.fn((..._args: unknown[]) => Promise.resolve(true))
vi.mock('../Login/SocialLogin/SocialLogin', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  startSocialSignIn: (...args: unknown[]) => start(...args),
}))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../hooks/useCatchError', () => ({ default: () => ({ catchError: vi.fn() }) }))

const KEYCLOAK = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth' },
  graphics: { backgroundColor: '#fff', displayName: 'Keycloak', icon: 'key', textColor: '#000' },
  kind: 'oidc',
  name: 'keycloak',
  path: '/oidc/keycloak',
}

const GITHUB = {
  extensions: { authCodeURL: 'https://idp.test/gh', redirectURL: 'http://localhost/auth' },
  graphics: { backgroundColor: '#fff', displayName: 'GitHub', icon: 'key', textColor: '#000' },
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}

const LoginProbe = () => {
  const location = useLocation()
  const type = useNavigationType()
  return <div data-testid='login-probe'>{`${location.pathname}${location.search}|${type}`}</div>
}

const renderAt = (address: string) => {
  render(
    <MemoryRouter initialEntries={[address]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Routes>
          <Route element={<Auth />} path='/auth' />
          <Route element={<LoginProbe />} path='/login' />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

const serve = (strategies: unknown[]) => {
  const fetchMock = vi.fn((_input: RequestInfo | URL) => Promise.resolve(new Response(JSON.stringify(strategies), { status: 200 })))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const urlOf = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  return input instanceof URL ? input.href : input.url
}
const exchanges = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.filter(([input]) => !urlOf(input).endsWith('/strategies')).length

beforeEach(() => {
  localStorage.clear()
  start.mockClear()
  serve([KEYCLOAK])
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Auth: a callback with nothing in it', () => {
  it('goes to the sign-in page, replacing this one', async () => {
    renderAt('/auth?kind=oidc')
    expect((await screen.findByTestId('login-probe')).textContent).toBe('/login|REPLACE')
  })

  it('keeps a ?next= that the sanitizer accepts', async () => {
    renderAt(`/auth?kind=oidc&next=${encodeURIComponent('/profile')}`)
    expect((await screen.findByTestId('login-probe')).textContent).toBe(`/login?next=${encodeURIComponent('/profile')}|REPLACE`)
  })

  it('drops a ?next= that the sanitizer refuses', async () => {
    renderAt(`/auth?kind=oidc&next=${encodeURIComponent('//evil.example')}`)
    expect((await screen.findByTestId('login-probe')).textContent).toBe('/login|REPLACE')
  })

  it('an empty error and an empty state count as none', async () => {
    renderAt('/auth?kind=oidc&error=&state=')
    expect((await screen.findByTestId('login-probe')).textContent).toBe('/login|REPLACE')
  })
})

describe('Auth: what keeps its page', () => {
  it('an error from the provider', async () => {
    renderAt('/auth?kind=oidc&error=access_denied')
    expect(await screen.findByRole('link', { name: 'Start the sign-in again' })).toBeTruthy()
    expect(screen.queryByTestId('login-probe')).toBeNull()
  })

  it('a state with no code: a trip that came back empty', async () => {
    renderAt('/auth?kind=oidc&state=the-state')
    expect(await screen.findByText(/There is no sign-in to finish here/)).toBeTruthy()
    expect(screen.queryByTestId('login-probe')).toBeNull()
  })

  it('a code with no state of ours, one strategy of its kind: one fresh sign-in is started, the code is not exchanged', async () => {
    const fetchMock = serve([KEYCLOAK])
    renderAt('/auth?kind=oidc&name=keycloak&code=the-code&state=the-state')
    await waitFor(() => { expect(start).toHaveBeenCalledTimes(1) })
    expect(start.mock.calls[0][0]).toMatchObject({ address: 'https://idp.test/authorize?client_id=x', automatic: true, kind: 'oidc' })
    expect(exchanges(fetchMock)).toBe(0)
    expect(screen.queryByTestId('login-probe')).toBeNull()
  })

  it('a code with no state of ours, two strategies of its kind: nothing is started, the way to start again is there, the code is not exchanged', async () => {
    const fetchMock = serve([KEYCLOAK, GITHUB])
    renderAt('/auth?kind=oidc&name=keycloak&code=the-code&state=the-state')
    expect(await screen.findByRole('link', { name: 'Start the sign-in again' })).toBeTruthy()
    expect(start).not.toHaveBeenCalled()
    expect(exchanges(fetchMock)).toBe(0)
    expect(screen.queryByTestId('login-probe')).toBeNull()
  })
})
