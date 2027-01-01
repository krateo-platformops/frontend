// @vitest-environment jsdom
/**
 * Component tests for the in-place SessionResumeModal (Wave-1 session honesty).
 *
 * Drives the REAL sessionResume store (raiseSessionExpired → CustomEvent → modal) end to
 * end with a mocked authn backend. The modal reflects EVERY enabled strategy (shared with the
 * Login page via pages/Login/AuthMethods):
 *  - basic / ldap: submitting credentials stores the fresh K_user, ROTATES the module-level
 *    token cache, resolves the pending resume 'resumed', and invalidates the react-query cache
 *    so the page refetches in place;
 *  - wrong credentials keep the modal up with an inline error (no logout, no toast);
 *  - a social/OIDC strategy renders its branded redirect button alongside the form;
 *  - an EMPTY strategies list (nothing to authenticate with) falls back to the legacy forceLogout.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { getAccessToken, invalidateAccessTokenCache } from '../../utils/getAccessToken'
import { __resetSessionResume, announceSessionRestored, isSessionResumePending, raiseSessionExpired } from '../../utils/sessionResume'

import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } },
    isLoading: false,
  }),
}))

vi.mock('../../utils/logout', () => ({
  forceLogout: vi.fn(() => Promise.resolve()),
}))

const { forceLogout } = await import('../../utils/logout')

const BASIC_STRATEGY = { kind: 'basic', name: 'basic', path: '/basic/login' }
const LDAP_STRATEGY = { kind: 'ldap', name: 'ldap', path: '/ldap/login' }
const GITHUB_OIDC = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth' },
  graphics: { backgroundColor: '#24292e', displayName: 'Sign in with GitHub', icon: 'fa-github', textColor: '#ffffff' },
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}

const FRESH_LOGIN = {
  accessToken: 'fresh-token',
  data: null,
  groups: ['admins'],
  user: { avatarURL: '', displayName: 'Jordan', username: 'jordan' },
}

/** fetch stub routed by URL: /strategies discovery + any strategy's login GET. */
const installFetchMock = (opts: { loginStatus?: number; strategies?: unknown[] }) => {
  const { loginStatus = 200, strategies = [BASIC_STRATEGY] } = opts
  const toUrl = (input: RequestInfo | URL): string => {
    if (typeof input === 'string') { return input }
    return input instanceof URL ? input.href : input.url
  }
  const fetchMock = vi.fn((input: RequestInfo | URL) => {
    const url = toUrl(input)
    if (url.endsWith('/strategies')) {
      return Promise.resolve(new Response(JSON.stringify(strategies), { status: 200 }))
    }
    // Any other URL is a strategy login GET (basic or ldap). An LDAP one without `?name=` gets what
    // authn really answers — 400 MissingConfigName (ldap/login.go:97-99) — so a stub that said 200 to
    // anything can no longer hide a nameless LDAP request, as it did.
    const parsed = new URL(url)
    if (parsed.pathname.endsWith('/ldap/login') && !parsed.searchParams.get('name')) {
      return Promise.resolve(new Response(
        JSON.stringify({ code: 400, details: { causes: [{ reason: 'MissingConfigName' }] }, kind: 'Status' }),
        { status: 400, statusText: 'Bad Request' },
      ))
    }
    return loginStatus === 200
      ? Promise.resolve(new Response(JSON.stringify(FRESH_LOGIN), { status: 200 }))
      : Promise.resolve(new Response('nope', { status: loginStatus, statusText: 'Unauthorized' }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

let queryClient: QueryClient

const renderModal = () => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    // The modal is mounted inside the Shell (inside the app Router); LoginForm renders a
    // <Link>, so the test needs a Router context too.
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <SessionResumeModal />
      </QueryClientProvider>
    </MemoryRouter>
  )
}

/** Raise a (real) session-expired and let the modal open + discover strategies.
 * The outcome promise is returned WRAPPED so `await raiseAndOpen()` does not flatten
 * (and block on) the still-pending resume itself. */
const raiseAndOpen = async (): Promise<{ outcome: Promise<'logout' | 'resumed'> }> => {
  let outcome!: Promise<'logout' | 'resumed'>
  act(() => { outcome = raiseSessionExpired() })
  await act(async () => { await Promise.resolve() })
  return { outcome }
}

const submitCredentials = (username: string, password: string, buttonName = 'Sign in') => {
  // The session-expired surface is a full-viewport role=dialog overlay (not an .ant-modal card),
  // so query the inputs by the dialog role rather than the antd modal class.
  const [usernameInput, passwordInput] = Array.from(document.querySelectorAll<HTMLInputElement>('[role="dialog"] input'))
  fireEvent.change(usernameInput, { target: { value: username } })
  fireEvent.change(passwordInput, { target: { value: password } })
  fireEvent.click(screen.getByRole('button', { name: buttonName }))
}

beforeAll(() => {
  // antd needs these browser APIs; jsdom has neither.
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({
      addEventListener: noop,
      addListener: noop,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: noop,
      removeListener: noop,
    }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})

beforeEach(() => {
  __resetSessionResume()
  invalidateAccessTokenCache()
  localStorage.clear()
  vi.mocked(forceLogout).mockClear()
})

afterEach(() => {
  // Unmount the previous root explicitly: a still-mounted SessionResumeModal from an
  // earlier test would ALSO answer the window event and duplicate every button query.
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('SessionResumeModal — in-place resume (credential strategies)', () => {
  it('re-authenticates in place: fresh K_user, rotated token cache, resumed outcome, query invalidation', async () => {
    installFetchMock({ strategies: [BASIC_STRATEGY, GITHUB_OIDC] })

    // The pre-expiry session: the token cache is warm with the STALE token.
    localStorage.setItem('K_user', JSON.stringify({ ...FRESH_LOGIN, accessToken: 'stale-token' }))
    expect(getAccessToken()).toBe('stale-token')
    // The note of whose session an earlier automatic sign-in opened: this sign-in may be somebody else's, so it goes.
    sessionStorage.setItem('KrateoSignedInNote', JSON.stringify({ name: 'Somebody Else' }))

    renderModal()
    const invalidateSpy = vi.spyOn(queryClient, 'invalidateQueries')

    const { outcome } = await raiseAndOpen()
    expect(await screen.findByText('Session expired')).toBeTruthy()

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy()
    })
    submitCredentials('jordan', 'secret')

    await waitFor(() => { expect(isSessionResumePending()).toBe(false) })

    // Fresh session stored where Login puts it…
    const stored = JSON.parse(localStorage.getItem('K_user')!) as { accessToken: string }
    expect(stored.accessToken).toBe('fresh-token')
    // …and the module-level token cache was invalidated (no stale-token replay).
    expect(getAccessToken()).toBe('fresh-token')
    expect(sessionStorage.getItem('KrateoSignedInNote')).toBeNull()
    // The coalesced 401 raisers are resolved as resumed (no logout, no navigation)…
    await expect(outcome).resolves.toBe('resumed')
    expect(forceLogout).not.toHaveBeenCalled()
    // …and the react-query cache is invalidated so the page refetches in place.
    expect(invalidateSpy).toHaveBeenCalled()
  })

  it('resumes an LDAP-only install in place (not just basic)', async () => {
    const fetchMock = installFetchMock({ strategies: [LDAP_STRATEGY] })
    renderModal()

    const { outcome } = await raiseAndOpen()
    // LDAP renders a credential form with its own button label.
    await waitFor(() => { expect(screen.getByRole('button', { name: 'LDAP sign in' })).toBeTruthy() })
    submitCredentials('jordan', 'secret', 'LDAP sign in')

    // The in-place resume hit the LDAP strategy's path, not a hard-coded /basic/login — and named
    // the LDAPConfig, which /ldap/login requires. (This used to assert the bare path, pinning the bug.)
    // Asserted BEFORE the outcome: a nameless request is refused, the outcome then never settles, and
    // the failure should name the URL rather than time out.
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith('http://authn.test/ldap/login?name=ldap', expect.objectContaining({ body: JSON.stringify({ password: 'secret', username: 'jordan' }), headers: { 'Content-Type': 'application/json' }, method: 'POST' })) })
    await expect(outcome).resolves.toBe('resumed')
    expect(forceLogout).not.toHaveBeenCalled()
  })

  it('renders every enabled method: a credential form AND the social redirect button', async () => {
    installFetchMock({ strategies: [BASIC_STRATEGY, GITHUB_OIDC] })
    renderModal()

    await raiseAndOpen()
    // basic → username/password form…
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy() })
    // …and the social/OIDC strategy → its branded redirect button (the bug: it used to be hidden).
    expect(screen.getByRole('button', { name: /Sign in with GitHub/ })).toBeTruthy()
  })

  it('puts an "or" between stacked credential forms, and one more before the social method', async () => {
    installFetchMock({ strategies: [BASIC_STRATEGY, LDAP_STRATEGY, GITHUB_OIDC] })
    renderModal()

    await raiseAndOpen()
    await waitFor(() => { expect(screen.getByRole('button', { name: /Sign in with GitHub/ })).toBeTruthy() })
    // Two dividers: between basic and ldap (each form is titled, so the two are told apart), and between
    // the ldap form and the github button.
    expect(screen.getAllByText('or', { exact: true })).toHaveLength(2)
  })

  it('wrong credentials keep the modal open with an inline error (still pending)', async () => {
    installFetchMock({ loginStatus: 401 })
    renderModal()

    await raiseAndOpen()
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy() })
    submitCredentials('jordan', 'wrong')

    expect(await screen.findByText('Wrong username or password.')).toBeTruthy()
    expect(isSessionResumePending()).toBe(true)
    expect(forceLogout).not.toHaveBeenCalled()
  })

  it('a server failure on sign-in says so in a plain sentence, never the HTTP status or its text', async () => {
    installFetchMock({ loginStatus: 503 })
    renderModal()

    await raiseAndOpen()
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy() })
    submitCredentials('jordan', 'pw')

    const alert = await screen.findByText(/the platform could not check your credentials/)
    expect(alert.textContent).not.toMatch(/503|Unauthorized/)
    expect(isSessionResumePending()).toBe(true)
  })
})

describe('SessionResumeModal — documented fallbacks', () => {
  it('an install with NO strategies falls back to the legacy forceLogout flow', async () => {
    installFetchMock({ strategies: [] })
    renderModal()

    const { outcome } = await raiseAndOpen()

    await waitFor(() => { expect(forceLogout).toHaveBeenCalledTimes(1) })
    await expect(outcome).resolves.toBe('logout')
    expect(isSessionResumePending()).toBe(false)
  })

  it('the explicit Sign out button hard-wipes via forceLogout(force)', async () => {
    installFetchMock({})
    renderModal()

    const { outcome } = await raiseAndOpen()
    await waitFor(() => { expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Sign out' }))

    await expect(outcome).resolves.toBe('logout')
    expect(forceLogout).toHaveBeenCalledWith('/login', { force: true })
  })
})

describe('SessionResumeModal — while the sign-in methods load', () => {
  it('says it is checking how to sign in, beside Sign out, until the methods have answered', async () => {
    const fetchMock = installFetchMock({})
    let answer: (response: Response) => void = () => undefined
    fetchMock.mockImplementationOnce(() => new Promise<Response>((resolve) => { answer = resolve }))
    renderModal()
    await raiseAndOpen()

    expect(screen.getByRole('status').textContent).toContain('Checking how you can sign in')
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()

    act(() => { answer(new Response(JSON.stringify([BASIC_STRATEGY]), { status: 200 })) })
    await waitFor(() => { expect(screen.queryByRole('status')).toBeNull() })
    expect(document.querySelector('[role="dialog"] input')).toBeTruthy()
  })

  it('a newer sign-in of the same person is there already (the page was put back): the dialog goes, the wait ends as resumed, the page reads again', async () => {
    installFetchMock({})
    renderModal()
    const refetch = vi.spyOn(queryClient, 'invalidateQueries')
    const { outcome } = await raiseAndOpen()
    expect(document.querySelector('[role="dialog"]')).not.toBeNull()
    act(() => { announceSessionRestored() })
    await expect(outcome).resolves.toBe('resumed')
    await waitFor(() => { expect(document.querySelector('[role="dialog"]')).toBeNull() })
    expect(isSessionResumePending()).toBe(false)
    expect(refetch).toHaveBeenCalledTimes(1)
    expect(forceLogout).not.toHaveBeenCalled()
  })
})
