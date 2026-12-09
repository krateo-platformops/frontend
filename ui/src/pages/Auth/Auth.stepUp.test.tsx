// @vitest-environment jsdom
/**
 * The OIDC callback serves two returns: a sign-in's and a step-up's. A `state` with the step-up prefix goes to
 * the step-up exchange (authn `/oidc/stepup`), never to `/oidc/login`, never writes `K_user`, and lands the
 * person back on the page they left.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { clearStepUpCredentials, credentialStatus } from '../../stepup/stepUpCredential'
import { dismissStepUpNotice } from '../../stepup/stepUpNotice'
import { clearResume, savePending, STEP_UP_PENDING_KEY, STEP_UP_STATE_PREFIX } from '../../stepup/stepUpPending'
import { signIn, stepUpToken } from '../../stepup/testSupport'

import Auth from './Auth'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../hooks/useCatchError', () => ({ default: () => ({ catchError: vi.fn() }) }))

const OIDC = {
  extensions: {
    authCodeURL: 'https://idp.test/authorize?client_id=x',
    redirectURL: 'http://localhost/auth',
    stepUpAuthCodeURL: 'https://idp.test/authorize?client_id=x&acr_values=gold',
    stepUpPath: '/oidc/stepup',
  },
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}

const Where = () => {
  const location = useLocation()
  return <p data-testid='where'>{`${location.pathname}${location.search}`}</p>
}

const renderCallback = (entry: string) => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={client}>
        <Routes>
          <Route element={<Auth />} path='/auth' />
          <Route element={<Where />} path='*' />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

const toUrl = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  return input instanceof URL ? input.href : input.url
}

const urls = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.map(([input]) => toUrl(input as RequestInfo | URL))

beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  clearStepUpCredentials()
  clearResume()
  dismissStepUpNotice()
  signIn('admin@example.com', { kind: 'oidc', name: 'github' })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('a step-up return at the OIDC callback', () => {
  it('exchanges at /oidc/stepup, not /oidc/login, keeps the session untouched, and lands back on the saved page', async () => {
    const token = stepUpToken('admin@example.com')
    const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(toUrl(input).endsWith('/strategies')
      ? new Response(JSON.stringify([OIDC]), { status: 200 })
      : new Response(JSON.stringify({ accessToken: token }), { status: 200 })))
    vi.stubGlobal('fetch', fetchMock)
    const sessionBefore = localStorage.getItem('K_user')
    savePending({ acr: 'gold', action: null, at: Date.now(), returnTo: '/access-requests?tab=waiting', state: `${STEP_UP_STATE_PREFIX}abc`, verifier: 'v' })

    renderCallback(`/auth?code=the-code&state=${STEP_UP_STATE_PREFIX}abc&kind=oidc`)

    await waitFor(() => { expect(screen.getByTestId('where').textContent).toBe('/access-requests?tab=waiting') })
    expect(urls(fetchMock).some((url) => url.includes('/oidc/stepup?name=github'))).toBe(true)
    expect(urls(fetchMock).some((url) => url.includes('/oidc/github'))).toBe(false)
    expect(localStorage.getItem('K_user')).toBe(sessionBefore)
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('valid')
    expect(sessionStorage.getItem(STEP_UP_PENDING_KEY)).toBeNull()
  })

  it('a step-up state this tab never sent exchanges nothing and loads the app normally', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('[]', { status: 200 })))
    vi.stubGlobal('fetch', fetchMock)
    renderCallback(`/auth?code=the-code&state=${STEP_UP_STATE_PREFIX}forged&kind=oidc`)
    await waitFor(() => { expect(screen.getByTestId('where').textContent).toBe('/') })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
  })

  it('a sign-in callback (its own state) is NOT taken for a step-up: it still goes to the login exchange', async () => {
    localStorage.setItem('KrateoSL', 'login-state')
    const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(toUrl(input).endsWith('/strategies')
      ? new Response(JSON.stringify([{ ...OIDC, extensions: { ...OIDC.extensions, redirectURL: 'http://localhost/auth' } }]), { status: 200 })
      : new Response(JSON.stringify({ accessToken: 'new-session' }), { status: 200 })))
    vi.stubGlobal('fetch', fetchMock)
    renderCallback('/auth?code=the-code&state=login-state&kind=oidc')
    await waitFor(() => { expect(urls(fetchMock).some((url) => url.includes('/oidc/github?name=github'))).toBe(true) })
    expect(urls(fetchMock).some((url) => url.includes('/oidc/stepup'))).toBe(false)
  })
})

describe('a step-up callback in a POPUP the portal opened', () => {
  const asPopup = (opener: { location: { origin: string }; postMessage: ReturnType<typeof vi.fn> } | null, name = '') => {
    Object.defineProperty(window, 'opener', { configurable: true, value: opener })
    Object.defineProperty(window, 'name', { configurable: true, value: name, writable: true })
  }
  afterEach(() => {
    Object.defineProperty(window, 'opener', { configurable: true, value: null })
    Object.defineProperty(window, 'name', { configurable: true, value: '', writable: true })
  })

  it('posts {type, code, state} to the opener at THIS origin (never "*"), closes, and exchanges nothing', async () => {
    const opener = { location: { origin: window.location.origin }, postMessage: vi.fn() }
    asPopup(opener, 'krateo-stepup')
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined)
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)

    renderCallback(`/auth?code=the-code&state=${STEP_UP_STATE_PREFIX}abc&kind=oidc`)

    await waitFor(() => { expect(opener.postMessage).toHaveBeenCalledTimes(1) })
    expect(opener.postMessage).toHaveBeenCalledWith({ code: 'the-code', state: `${STEP_UP_STATE_PREFIX}abc`, type: 'krateo-stepup' }, window.location.origin)
    expect(close).toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('none')
    close.mockRestore()
  })

  it('a refused provider answer is forwarded as an error with the state, no code', async () => {
    const opener = { location: { origin: window.location.origin }, postMessage: vi.fn() }
    asPopup(opener)
    const close = vi.spyOn(window, 'close').mockImplementation(() => undefined)
    renderCallback(`/auth?error=access_denied&state=${STEP_UP_STATE_PREFIX}abc&kind=oidc`)
    await waitFor(() => { expect(opener.postMessage).toHaveBeenCalledTimes(1) })
    expect(opener.postMessage).toHaveBeenCalledWith({ error: 'access_denied', state: `${STEP_UP_STATE_PREFIX}abc`, type: 'krateo-stepup' }, window.location.origin)
    close.mockRestore()
  })

  it('an opener of ANOTHER origin gets nothing', async () => {
    const opener = { location: { origin: 'https://evil.example.com' }, postMessage: vi.fn() }
    asPopup(opener)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('[]', { status: 200 }))))
    renderCallback(`/auth?code=the-code&state=${STEP_UP_STATE_PREFIX}abc&kind=oidc`)
    await waitFor(() => { expect(screen.getByTestId('where').textContent).toBe('/') })
    expect(opener.postMessage).not.toHaveBeenCalled()
  })

  it('a window named for the code step that lost its opener says so, and does not load the portal inside itself', async () => {
    asPopup(null, 'krateo-stepup')
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    renderCallback(`/auth?code=the-code&state=${STEP_UP_STATE_PREFIX}abc&kind=oidc`)
    expect(await screen.findByText(/can't be reached any more/)).toBeTruthy()
    expect(screen.queryByTestId('where')).toBeNull()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a tab that made its OWN redirect trip with this state is that trip\'s return, even with an opener', async () => {
    const opener = { location: { origin: window.location.origin }, postMessage: vi.fn() }
    asPopup(opener)
    const token = stepUpToken('admin@example.com')
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => Promise.resolve(toUrl(input).endsWith('/strategies')
      ? new Response(JSON.stringify([OIDC]), { status: 200 })
      : new Response(JSON.stringify({ accessToken: token }), { status: 200 }))))
    savePending({ acr: 'gold', action: null, at: Date.now(), returnTo: '/access-requests', state: `${STEP_UP_STATE_PREFIX}abc`, verifier: 'v' })
    renderCallback(`/auth?code=the-code&state=${STEP_UP_STATE_PREFIX}abc&kind=oidc`)
    await waitFor(() => { expect(screen.getByTestId('where').textContent).toBe('/access-requests') })
    expect(opener.postMessage).not.toHaveBeenCalled()
    expect(credentialStatus('gold', 'admin@example.com').state).toBe('valid')
  })
})
