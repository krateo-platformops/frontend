// @vitest-environment jsdom
/**
 * The session dialog for a redirect method (OIDC, OAuth): the sign-in happens in a small window and the page behind the dialog stays as it is.
 * The REAL session-resume store, modal and sign-in window are driven; the browser window, authn and the provider are stand-ins.
 *
 *  - the page's typed text is still there after the sign-in (and the sign-in never calls the page's own redirect, which is what loses it);
 *  - the same person resumes in place; anybody else gets what a redirect return gives: the new session, whose it is, and a fresh page;
 *  - a blocked window, a closed window, a refused sign-in, a second step: the dialog stays, says it, and offers the redirect with what it loses;
 *  - two sign-in presses open one window; two 401s raise one dialog.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { startSocialSignIn } from '../../pages/Login/SocialLogin/SocialLogin'
import { registerLeaveEntry } from '../../utils/leaveGuard'
import { __resetSessionResume, isSessionResumePending, raiseSessionExpired } from '../../utils/sessionResume'

import { resetResumeWindowForTests, RESUME_MESSAGE } from './resumeWindow'
import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../utils/logout', () => ({ forceLogout: vi.fn(() => Promise.resolve()) }))
vi.mock('../../stepup/popupVerify', () => ({ cancelVerifyPopup: vi.fn() }))
vi.mock('../../pages/Login/SocialLogin/SocialLogin', async (importOriginal) => ({
  ...(await importOriginal<Record<string, unknown>>()),
  codeChallengeOf: vi.fn(() => Promise.resolve('the-challenge')),
  startSocialSignIn: vi.fn(() => Promise.resolve(true)),
  usesPkce: vi.fn(() => Promise.resolve(true)),
}))

const ORIGIN = 'http://localhost:3000'
const SSO = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: `${ORIGIN}/auth` },
  graphics: { backgroundColor: '#24292e', displayName: 'Sign in with SSO', icon: 'fa-github', textColor: '#ffffff' },
  kind: 'oidc',
  name: 'sso',
  path: '/oidc/grant',
}
const login = (username: string, displayName: string) => ({ accessToken: `token-of-${username}`, data: null, groups: [], user: { avatarURL: '', displayName, username } })
const JORDAN = login('jordan', 'Jordan')
const ALEX = login('alex', 'Alex')

interface FakeWindow { close: ReturnType<typeof vi.fn>; closed: boolean; focus: ReturnType<typeof vi.fn>; location: { href: string } }
let popup: FakeWindow
let openMock: ReturnType<typeof vi.fn>
let assignMock: ReturnType<typeof vi.fn>
let exchangeAnswer: { body: unknown; headers?: Record<string, string>; status: number }
let queryClient: QueryClient
let unregister: (() => void) | null = null

const addressOf = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  return input instanceof URL ? input.href : input.url
}

const installFetch = () => vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => {
  const url = addressOf(input)
  if (url.endsWith('/strategies')) { return Promise.resolve(new Response(JSON.stringify([SSO]), { status: 200 })) }
  return Promise.resolve(new Response(JSON.stringify(exchangeAnswer.body), { headers: exchangeAnswer.headers ?? {}, status: exchangeAnswer.status }))
}))

/** The page behind the dialog: a form being filled in, so there is typed text to lose. */
const Page = () => <textarea aria-label='Notes' defaultValue='' />

const renderPage = () => {
  queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return render(
    <MemoryRouter>
      <QueryClientProvider client={queryClient}>
        <Page />
        <SessionResumeModal />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

/** The outcome comes WRAPPED so `await raise()` does not wait for the pending resume itself. */
const raise = async (): Promise<{ outcome: Promise<'logout' | 'resumed'> }> => {
  let outcome!: Promise<'logout' | 'resumed'>
  act(() => { outcome = raiseSessionExpired() })
  await act(async () => { await Promise.resolve() })
  return { outcome }
}

/** The sign-in button is pressed, the window goes to the provider, and the provider's return comes back to the dialog's page. */
const pressSignIn = async () => {
  fireEvent.click(await screen.findByRole('button', { name: 'Sign in with SSO' }))
}
const comeBack = async (code = 'the-code') => {
  await waitFor(() => { expect(popup.location.href).toContain('state=') })
  const state = new URL(popup.location.href).searchParams.get('state')!
  const event = new MessageEvent('message', { data: { code, state, type: RESUME_MESSAGE }, origin: ORIGIN })
  Object.defineProperty(event, 'source', { value: popup })
  act(() => { window.dispatchEvent(event) })
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

beforeEach(() => {
  __resetSessionResume()
  resetResumeWindowForTests()
  localStorage.clear()
  sessionStorage.clear()
  popup = { close: vi.fn(), closed: false, focus: vi.fn(), location: { href: '' } }
  openMock = vi.fn(() => popup)
  assignMock = vi.fn()
  vi.stubGlobal('open', openMock)
  vi.stubGlobal('location', { ...window.location, assign: assignMock, origin: ORIGIN, pathname: '/forms/new', search: '' })
  exchangeAnswer = { body: JORDAN, status: 200 }
  installFetch()
  vi.mocked(startSocialSignIn).mockClear()
  // The person who was signed in when the session ended.
  localStorage.setItem('K_user', JSON.stringify({ ...JORDAN, accessToken: 'expired-token' }))
})

afterEach(() => {
  unregister?.()
  unregister = null
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

/** A form with changes is open on the page (the leave guard's registry, as the Form registers). */
const openFormWithChanges = () => {
  unregister = registerLeaveEntry({ changed: () => 2, name: () => undefined, saveDraft: undefined, scope: 'page', verb: () => 'create' })
}

describe('a redirect method signs in again in a window, and the page stays', () => {
  it('the typed text is still there, the dialog closes, the session is resumed, and the page never went to the provider', async () => {
    renderPage()
    fireEvent.change(screen.getByLabelText('Notes'), { target: { value: 'half a sentence I typed' } })
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { outcome } = await raise()
    await pressSignIn()
    expect(openMock).toHaveBeenCalledTimes(1)
    // CONTROL: the page's own redirect is what loses typed text; it is not used.
    expect(startSocialSignIn).not.toHaveBeenCalled()
    expect(await screen.findByText('Go to the other window to finish signing in. This page stays as it is.')).toBeTruthy()
    await comeBack()
    await expect(outcome).resolves.toBe('resumed')
    expect(screen.getByLabelText<HTMLTextAreaElement>('Notes').value).toBe('half a sentence I typed')
    // antd takes the dialog out of the page when its leave animation ends, not when it is told to close
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
    expect((JSON.parse(localStorage.getItem('K_user')!) as { accessToken: string }).accessToken).toBe('token-of-jordan')
    expect(invalidate).toHaveBeenCalled()
    expect(assignMock).not.toHaveBeenCalled()
    expect(isSessionResumePending()).toBe(false)
  })

  it('pressing the button twice opens one window; two expired requests raise one dialog', async () => {
    renderPage()
    await raise()
    await raise()
    expect(screen.getAllByRole('dialog')).toHaveLength(1)
    await pressSignIn()
    await pressSignIn()
    expect(openMock).toHaveBeenCalledTimes(1)
    expect(popup.focus).toHaveBeenCalled()
  })
})

describe('whose session came back', () => {
  it('somebody else: the new session is stored, the portal says whose it is, and the page is loaded afresh, not resumed', async () => {
    exchangeAnswer = { body: ALEX, status: 200 }
    sessionStorage.setItem('KrateoSignedInNote', JSON.stringify({ name: 'Somebody Else' }))
    localStorage.setItem('K_sessionResumeNext', '/forms/new')
    renderPage()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { outcome } = await raise()
    let resolved: string | null = null
    void outcome.then((value) => { resolved = value })
    await pressSignIn()
    await comeBack()
    await waitFor(() => { expect(assignMock).toHaveBeenCalledWith('/forms/new') })
    expect((JSON.parse(localStorage.getItem('K_user')!) as { user: { username: string } }).user.username).toBe('alex')
    expect(JSON.parse(sessionStorage.getItem('KrateoSignedInNote')!)).toEqual({ name: 'Alex' })
    expect(invalidate).not.toHaveBeenCalled()
    expect(resolved).toBeNull()
    expect(localStorage.getItem('K_sessionResumeNext')).toBeNull()
  })

  it('a session whose old name is not known is treated the same way', async () => {
    localStorage.removeItem('K_user')
    renderPage()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    await raise()
    await pressSignIn()
    await comeBack()
    await waitFor(() => { expect(assignMock).toHaveBeenCalled() })
    expect(invalidate).not.toHaveBeenCalled()
  })
})

describe('when the window does not finish', () => {
  it('blocked: the dialog stays, says so, offers the redirect, and says what it loses only when a form has changes', async () => {
    openMock.mockReturnValue(null)
    openFormWithChanges()
    renderPage()
    await raise()
    await pressSignIn()
    expect(await screen.findByText('Your browser didn’t open the sign-in window.')).toBeTruthy()
    expect(screen.getByText('You’ll come back to this page, but what you typed and didn’t save will be lost.')).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Open the window' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Sign in on this page instead' }))
    expect(startSocialSignIn).toHaveBeenCalledWith(expect.objectContaining({ address: SSO.extensions.authCodeURL, kind: 'oidc' }))
  })

  it('the lost-text sentence is ONE with the one that says the person comes back, under the buttons; without changes it is the plain one', async () => {
    openMock.mockReturnValue(null)
    openFormWithChanges()
    renderPage()
    await raise()
    await pressSignIn()
    await screen.findByText('Your browser didn’t open the sign-in window.')
    expect(screen.queryByText('You will come back to this page.')).toBeNull()
    const sentence = screen.getByText('You’ll come back to this page, but what you typed and didn’t save will be lost.')
    const redirect = screen.getByRole('button', { name: 'Sign in on this page instead' })
    // under the buttons, not above them
    expect(redirect.compareDocumentPosition(sentence) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('without changes the same place says only that the person comes back', async () => {
    openMock.mockReturnValue(null)
    renderPage()
    await raise()
    await pressSignIn()
    await screen.findByText('Your browser didn’t open the sign-in window.')
    expect(screen.getByText('You will come back to this page.')).toBeTruthy()
  })

  it('while the window is open the page-stays sentence is not said twice', async () => {
    renderPage()
    await raise()
    await pressSignIn()
    expect(await screen.findByText('Go to the other window to finish signing in. This page stays as it is.')).toBeTruthy()
    expect(screen.queryByText('Your page and what you were doing stay as they are.')).toBeNull()
  })

  it('blocked with no form open: the same, without the warning about lost text', async () => {
    openMock.mockReturnValue(null)
    renderPage()
    await raise()
    await pressSignIn()
    expect(await screen.findByText('Your browser didn’t open the sign-in window.')).toBeTruthy()
    expect(screen.queryByText('You’ll come back to this page, but what you typed and didn’t save will be lost.')).toBeNull()
    expect(screen.getByRole('button', { name: 'Sign in on this page instead' })).toBeTruthy()
  })

  it('closed before it finished: the dialog says so and the window can be opened again', async () => {
    renderPage()
    await raise()
    await pressSignIn()
    await waitFor(() => { expect(popup.location.href).toContain('state=') })
    popup.closed = true
    // A close is believed when seen on two polls (500 ms apart), so the sentence takes about a second.
    expect(await screen.findByText('The sign-in window was closed before you finished.', {}, { timeout: 4000 })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Open the window' }))
    expect(openMock).toHaveBeenCalledTimes(2)
  })

  it('a refused sign-in: the usual sentence, the dialog stays, the page is untouched', async () => {
    exchangeAnswer = { body: { code: 401, kind: 'Status' }, status: 401 }
    renderPage()
    await raise()
    await pressSignIn()
    await comeBack()
    expect(await screen.findByText(/We couldn’t sign you in/)).toBeTruthy()
    expect(assignMock).not.toHaveBeenCalled()
    expect(isSessionResumePending()).toBe(true)
  })

  it('a second step: it says so, offers only the redirect, and nothing is left behind', async () => {
    exchangeAnswer = { body: { code: 403, details: { causes: [{ reason: 'SecondFactorRequired' }] }, kind: 'Status' }, status: 403 }
    const before = JSON.stringify({ ...localStorage })
    renderPage()
    await raise()
    await pressSignIn()
    await comeBack()
    expect(await screen.findByText('This sign-in needs one more step that can’t be done in the window.')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Open the window' })).toBeNull()
    expect(screen.getByRole('button', { name: 'Sign in on this page instead' })).toBeTruthy()
    // The stash for the redirect is the one the dialog made on opening; no state, no verifier, the old session untouched.
    const after = { ...localStorage }
    delete after.K_sessionResumeNext
    expect(JSON.stringify(after)).toBe(before)
    expect(popup.close).toHaveBeenCalled()
  })
})

describe('the sign-in service is busy', () => {
  it('the dialog stays and says so; both ways to start again wait as long as the service asked, and then a new window opens', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    exchangeAnswer = { body: { details: { causes: [{ message: 'raw text', reason: 'SignInLimitReached' }] } }, headers: { 'Retry-After': '1' }, status: 503 }
    renderPage()
    await raise()
    await pressSignIn()
    await comeBack()

    expect(await screen.findByText('Too many people are signing in right now. Try again in a few seconds.')).toBeTruthy()
    const button = (name: string) => screen.getByRole<HTMLButtonElement>('button', { name })
    expect(button('Try again').disabled).toBe(true)
    expect(button('Sign in on this page instead').disabled).toBe(true)
    expect(screen.getByText('You can try again in 1 second.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('raw text')

    await waitFor(() => { expect(button('Try again').disabled).toBe(false) }, { timeout: 3000 })
    expect(button('Sign in on this page instead').disabled).toBe(false)
    expect(openMock).toHaveBeenCalledTimes(1)
    fireEvent.click(button('Try again'))
    expect(openMock).toHaveBeenCalledTimes(2)
    vi.mocked(Math.random).mockRestore()
  })
})
