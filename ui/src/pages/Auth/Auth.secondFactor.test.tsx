// @vitest-environment jsdom
/**
 * A second factor at sign-in (authn#255), on the callback page: the exchange answers 403 with SecondFactorRequired, or with
 * SignInMethodNotAllowed. The page says the next step in its own words, offers the way on as a button, and never hints that an
 * account is locked. The second round is its own start (`secondFactorAuthCodeURL`, from /strategies, never built here), bound to the
 * state of that start, so a second refusal for a second factor is the message about the next code and not the same page again.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Auth from './Auth'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } },
    isLoading: false,
  }),
}))

const catchError = vi.fn()
vi.mock('../../hooks/useCatchError', () => ({
  default: () => ({ catchError }),
}))

const start = vi.fn((..._args: unknown[]) => Promise.resolve(true))
vi.mock('../Login/SocialLogin/SocialLogin', async (importOriginal) => ({
  ...await importOriginal<Record<string, unknown>>(),
  startSocialSignIn: (...args: unknown[]) => start(...args),
}))

const graphics = (displayName: string) => ({ backgroundColor: '#fff', displayName, icon: 'key', textColor: '#000' })

/** A strategy that can prove a second factor: it carries the address of the second round. */
const KEYCLOAK = {
  extensions: {
    authCodeURL: 'https://idp.test/authorize?client_id=x',
    redirectURL: 'http://localhost/auth',
    secondFactorAuthCodeURL: 'https://idp.test/authorize?client_id=x&acr_values=2',
  },
  graphics: graphics('Keycloak'),
  kind: 'oidc',
  name: 'keycloak',
  path: '/oidc/keycloak',
}
/** One that cannot: no such address. */
const GITHUB = {
  extensions: { authCodeURL: 'https://idp.test/gh', redirectURL: 'http://localhost/auth' },
  graphics: graphics('GitHub'),
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}

const statusBody = (reason: string) => JSON.stringify({ details: { causes: [{ message: 'human text', reason }] } })

const toUrl = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  return input instanceof URL ? input.href : input.url
}

const installFetchMock = (reason: string, strategies: unknown[]) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (
    toUrl(input).endsWith('/strategies')
      ? Promise.resolve(new Response(JSON.stringify(strategies), { status: 200 }))
      : Promise.resolve(new Response(statusBody(reason), { status: 403, statusText: 'Forbidden' }))
  )))
}

const renderCallback = (kind: string, name: string) => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <MemoryRouter initialEntries={[`/auth?code=the-code&state=the-state&kind=${kind}&name=${name}`]}>
      <QueryClientProvider client={queryClient}>
        <Auth />
      </QueryClientProvider>
    </MemoryRouter>
  )
}

beforeEach(() => {
  catchError.mockClear()
  start.mockClear()
  localStorage.clear()
  localStorage.setItem('KrateoSL', 'the-state')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a second factor is asked for', () => {
  it('says one more step, with one button that starts the second round at the address /strategies served', async () => {
    installFetchMock('SecondFactorRequired', [KEYCLOAK])
    renderCallback('oidc', 'keycloak')

    await waitFor(() => expect(screen.getByText('One more step')).toBeTruthy())
    expect(screen.getByText(/wait for its next code/i)).toBeTruthy()
    // Nothing moves by itself, and no toast: the page is the whole message.
    expect(start).not.toHaveBeenCalled()
    expect(catchError).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    expect(start).toHaveBeenCalledWith({
      address: KEYCLOAK.extensions.secondFactorAuthCodeURL,
      authnBase: 'http://authn.test',
      kind: 'oidc',
      secondRound: true,
    })
  })

  it('refused after the FIRST second round (a code app was perhaps just set up): one more step, once, with the sentence about the next code and a Continue to the same address', async () => {
    localStorage.setItem('KrateoSL2', 'the-state')
    installFetchMock('SecondFactorRequired', [KEYCLOAK])
    renderCallback('oidc', 'keycloak')

    await waitFor(() => expect(screen.getByText('One more step')).toBeTruthy())
    expect(screen.getByText('If you’ve just set up your code app, sign in with the next code it shows.')).toBeTruthy()
    // The page cannot know that an app was set up, so it does not say it was.
    expect(document.body.textContent).not.toMatch(/that worked|each code works only once/i)
    expect(screen.queryByText('Sign-in not completed')).toBeNull()
    expect(start).not.toHaveBeenCalled()
    expect(catchError).not.toHaveBeenCalled()
    // The mark is spent with the state.
    expect(localStorage.getItem('KrateoSL2')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Continue' }))
    // The same address, marked as the repeat: a refusal that comes back from it ends in the page below.
    expect(start).toHaveBeenCalledWith({
      address: KEYCLOAK.extensions.secondFactorAuthCodeURL,
      authnBase: 'http://authn.test',
      kind: 'oidc',
      repeat: true,
      secondRound: true,
    })
  })

  it('refused again after that repeat, it is the message about the next code, with no Continue and no loop', async () => {
    localStorage.setItem('KrateoSL2', 'the-state.again')
    installFetchMock('SecondFactorRequired', [KEYCLOAK])
    renderCallback('oidc', 'keycloak')

    await waitFor(() => expect(screen.getByText(/each code works only once/i)).toBeTruthy())
    expect(screen.getByText('Sign-in not completed')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy()
    expect(start).not.toHaveBeenCalled()
    // The mark is spent with the state.
    expect(localStorage.getItem('KrateoSL2')).toBeNull()
  })

  it('a strategy with no second-round address cannot offer Continue: it says start again', async () => {
    installFetchMock('SecondFactorRequired', [GITHUB])
    renderCallback('oidc', 'github')

    await waitFor(() => expect(screen.getByText('Sign-in not completed')).toBeTruthy())
    expect(screen.queryByRole('button', { name: 'Continue' })).toBeNull()
    expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy()
  })

  it('never hints that an account is locked, on any of these pages', async () => {
    installFetchMock('SecondFactorRequired', [KEYCLOAK])
    renderCallback('oidc', 'keycloak')
    await waitFor(() => expect(screen.getByText('One more step')).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/locked|blocked|suspended|too many/i)
  })
})

describe('the way the person signed in cannot confirm a second factor', () => {
  it('names the providers that can, each as a button that starts an ordinary sign-in', async () => {
    installFetchMock('SignInMethodNotAllowed', [GITHUB, KEYCLOAK])
    renderCallback('oidc', 'github')

    await waitFor(() => expect(screen.getByText(/can’t confirm a second factor/i)).toBeTruthy())
    expect(screen.getByText('Sign in through Keycloak instead.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /GitHub/ })).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in with Keycloak' }))
    expect(start).toHaveBeenCalledWith({ address: KEYCLOAK.extensions.authCodeURL, authnBase: 'http://authn.test', kind: 'oidc' })
    expect(catchError).not.toHaveBeenCalled()
  })

  it('a provider whose label is a sentence is named by the name in it, not by the sentence', async () => {
    installFetchMock('SignInMethodNotAllowed', [GITHUB, { ...KEYCLOAK, graphics: { ...KEYCLOAK.graphics, displayNameKey: 'app.auth.social-login.sign-in-with', displayNameParams: { name: 'Acme' } } }])
    renderCallback('oidc', 'github')

    await waitFor(() => expect(screen.getByText('Sign in through Acme instead.')).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Sign in with Acme' })).toBeTruthy()
  })

  it('with no such provider, says so without a name and goes back to the login page', async () => {
    installFetchMock('SignInMethodNotAllowed', [GITHUB])
    renderCallback('oidc', 'github')

    await waitFor(() => expect(screen.getByText(/ask whoever runs the platform which one/i)).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Return to the Login page' })).toBeTruthy()
    expect(start).not.toHaveBeenCalled()
  })
})
