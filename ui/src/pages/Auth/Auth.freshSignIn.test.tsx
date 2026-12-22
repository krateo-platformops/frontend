// @vitest-environment jsdom
/**
 * A return from the identity provider that this browser did not start (a person set or reset a password
 * through the link in an email, and the provider sends that new tab to /auth?kind=oidc&code=...) begins ONE
 * fresh, ordinary sign-in instead of ending in an error.
 *
 * THE ASSERTION THAT MATTERS, in every case below: no request ever carries the foreign code. The code is not
 * exchanged when the returned state is not exactly the one this browser recorded; the fresh sign-in has its
 * own state and verifier. The first case is the CONTROL for that claim: a matching return does send its code,
 * through the same request spy, so a spy that saw nothing would not pass for a page that sent nothing.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { signOut } from '../../utils/logout'
import { SIGNED_IN_NOTE_KEY } from '../../utils/signedInNote'
import { SIGNED_OUT_KEY, wasSignedOut } from '../../utils/signedOutMark'

import Auth from './Auth'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../hooks/useCatchError', () => ({ default: () => ({ catchError: vi.fn() }) }))

const OIDC = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x&state=authn-own-state', redirectURL: 'http://localhost/auth' },
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}
const FOREIGN = 'the-foreign-code'
const MISMATCH_TEXT = /does not belong to a sign-in started in this browser/i

const toUrl = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  return input instanceof URL ? input.href : input.url
}

/** Every request that left the page, with its headers: the one place a code could be sent from. */
const install = (strategies: unknown[] = [OIDC]) => {
  const fetchMock = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(toUrl(input).endsWith('/strategies')
    ? new Response(JSON.stringify(strategies), { status: 200 })
    : new Response(JSON.stringify({ accessToken: 't' }), { status: 200 })))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const carriesCode = (fetchMock: ReturnType<typeof install>, code: string) => fetchMock.mock.calls
  .some(([input, init]) => toUrl(input).includes(code) || JSON.stringify(init ?? {}).includes(code))

const location = { hash: '', href: 'http://localhost/auth', origin: 'http://localhost', pathname: '/auth', protocol: 'http:', replace: vi.fn(), search: '' }
const original = window.location

const renderReturn = (entry: string) => {
  render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Auth />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

/** Where the page sent the browser, when it did. */
const sentTo = (): URL | null => (location.href === 'http://localhost/auth' ? null : new URL(location.href))

beforeEach(() => {
  localStorage.clear()
  location.href = 'http://localhost/auth'
  location.search = ''
  sessionStorage.clear()
  location.replace.mockClear()
  Object.defineProperty(window, 'location', { configurable: true, value: location })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  Object.defineProperty(window, 'location', { configurable: true, value: original })
})

describe('a return this browser did not start', () => {
  it('CONTROL: a return whose state is the recorded one exchanges its code, and the spy sees it', async () => {
    localStorage.setItem('KrateoSL', 'recorded')
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=recorded`)
    await waitFor(() => expect(carriesCode(fetchMock, FOREIGN)).toBe(true))
    expect(sentTo()).toBeNull()
  })

  it('no state recorded: begins a fresh sign-in with its own state and verifier, and the foreign code goes nowhere', async () => {
    localStorage.setItem('K_sessionResumeNext', '/compositions')
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)

    await waitFor(() => expect(sentTo()).not.toBeNull())
    const target = sentTo()!
    expect(target.origin + target.pathname).toBe('https://idp.test/authorize')
    const fresh = target.searchParams.get('state')!
    expect(fresh).not.toBe('whatever')
    expect(fresh).not.toBe('authn-own-state')
    expect(target.searchParams.get('code_challenge')).toBeTruthy()
    // Recorded, with the verifier, and marked as started by the page, bound to that state.
    expect(localStorage.getItem('KrateoSL')).toBe(fresh)
    expect(localStorage.getItem('KrateoSLAuto')).toBe(fresh)
    expect(localStorage.getItem('KrateoSLV')).toBeTruthy()
    // The page to return to is kept.
    expect(localStorage.getItem('K_sessionResumeNext')).toBe('/compositions')
    // It shows its usual line while it goes on, and no message.
    expect(screen.queryByText(MISMATCH_TEXT)).toBeNull()
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
    expect(carriesCode(fetchMock, 'whatever')).toBe(false)
  })

  it('a different state recorded (a reset started from the login page): the same, and the old verifier is replaced', async () => {
    localStorage.setItem('KrateoSL', 'started-from-login')
    localStorage.setItem('KrateoSLV', 'old-verifier')
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=other`)

    await waitFor(() => expect(sentTo()).not.toBeNull())
    expect(localStorage.getItem('KrateoSL')).toBe(sentTo()!.searchParams.get('state'))
    expect(localStorage.getItem('KrateoSLV')).not.toBe('old-verifier')
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('a second mismatch, the return of that very attempt, is the message and starts nothing', async () => {
    // What the first case left behind: the fresh state, and the mark bound to it.
    localStorage.setItem('KrateoSL', 'fresh-state')
    localStorage.setItem('KrateoSLAuto', 'fresh-state')
    localStorage.setItem('KrateoSLV', 'fresh-verifier')
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=not-the-fresh-state`)

    await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
    expect(sentTo()).toBeNull()
    // Spent like the state: nothing left to start a third time, or to validate a later return.
    expect(localStorage.getItem('KrateoSL')).toBeNull()
    expect(localStorage.getItem('KrateoSLAuto')).toBeNull()
    expect(localStorage.getItem('KrateoSLV')).toBeNull()
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('the effect running again (a /strategies refetch) neither starts a second sign-in nor sends the foreign code', async () => {
    // Once: the first run spends the recorded state and starts the fresh sign-in; a re-run finds no state and must not go round again.
    const fetchMock = install()
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <MemoryRouter initialEntries={[`/auth?kind=oidc&code=${FOREIGN}&state=whatever`]}>
        <QueryClientProvider client={queryClient}>
          <Auth />
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(sentTo()).not.toBeNull())
    const first = { state: localStorage.getItem('KrateoSL'), target: location.href, verifier: localStorage.getItem('KrateoSLV') }
    expect(first.state).toBeTruthy()
    fetchMock.mockImplementation((input: RequestInfo | URL) => Promise.resolve(toUrl(input).endsWith('/strategies')
      ? new Response(JSON.stringify([{ ...OIDC, extensions: { ...OIDC.extensions, authCodeURL: 'https://idp.test/authorize?client_id=x&state=changed' } }]), { status: 200 })
      : new Response('{}', { status: 200 })))
    await queryClient.refetchQueries()
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(fetchMock.mock.calls.filter(([input]) => toUrl(input).endsWith('/strategies')).length).toBeGreaterThan(1)
    expect({ state: localStorage.getItem('KrateoSL'), target: location.href, verifier: localStorage.getItem('KrateoSLV') }).toEqual(first)
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('a mark left by an older attempt, naming another state, does not count as this one\'s', async () => {
    localStorage.setItem('KrateoSL', 'recorded')
    localStorage.setItem('KrateoSLAuto', 'an-older-state')
    install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=other`)
    await waitFor(() => expect(sentTo()).not.toBeNull())
  })

  it('an error from the provider stays a message', async () => {
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever&error=access_denied`)
    await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
    expect(sentTo()).toBeNull()
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('two strategies of the kind: the person chooses, so the message', async () => {
    const fetchMock = install([OIDC, { ...OIDC, name: 'other', path: '/oidc/other' }])
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)
    await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
    expect(sentTo()).toBeNull()
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('no strategy of the kind with an authorization address: the message', async () => {
    install([{ ...OIDC, extensions: { redirectURL: 'http://localhost/auth' } }])
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)
    await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
    expect(sentTo()).toBeNull()
  })

  it('the address comes from /strategies, never from the page\'s own address', async () => {
    install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever&authCodeURL=${encodeURIComponent('https://evil.test/authorize')}&next=https://evil.test`)
    await waitFor(() => expect(sentTo()).not.toBeNull())
    expect(sentTo()!.origin).toBe('https://idp.test')
  })

  it('right after signing out: the message, not a silent sign-in; and signing out is what leaves the mark', async () => {
    localStorage.setItem('K_user', '{}')
    localStorage.setItem('KrateoSL', 'stale')
    await signOut('/login')
    // The wipe took everything, and the mark was written after it.
    expect(localStorage.getItem('K_user')).toBeNull()
    expect(localStorage.getItem('KrateoSL')).toBeNull()
    expect(localStorage.getItem(SIGNED_OUT_KEY)).not.toBeNull()
    expect(wasSignedOut()).toBe(true)

    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)
    await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
    expect(location.replace).toHaveBeenCalledTimes(1)
    expect(sentTo()).toBeNull()
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('no code: nothing to start from, the usual message', async () => {
    install()
    renderReturn('/auth?kind=oidc&state=whatever')
    await waitFor(() => expect(screen.getByText(/no sign-in to finish here/i)).toBeTruthy())
    expect(sentTo()).toBeNull()
  })
})

const SESSION = JSON.stringify({ accessToken: 'opaque-token', user: { displayName: 'Ada Lovelace', username: 'ada' } })
const jwtExpiring = (exp: number) => `h.${btoa(JSON.stringify({ exp })).replace(/=+$/, '')}.s`

describe('what the page leaves alone, and what it says', () => {
  it('an open session is never replaced: nothing started, nothing spent, a short page leads back', async () => {
    localStorage.setItem('K_user', SESSION)
    localStorage.setItem('KrateoSL', 'recorded')
    localStorage.setItem('KrateoSLV', 'verifier')
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)

    await waitFor(() => expect(screen.getByText('You’re already signed in as Ada Lovelace')).toBeTruthy())
    expect(screen.getByRole('link', { name: 'Back to the portal' }).getAttribute('href')).toBe('/')
    expect(sentTo()).toBeNull()
    expect(localStorage.getItem('K_user')).toBe(SESSION)
    expect(localStorage.getItem('KrateoSL')).toBe('recorded')
    expect(localStorage.getItem('KrateoSLV')).toBe('verifier')
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('CONTROL: a session whose token has expired is not one to keep, so the fresh sign-in begins', async () => {
    localStorage.setItem('K_user', JSON.stringify({ accessToken: jwtExpiring(Math.floor(Date.now() / 1000) - 60) }))
    install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)
    await waitFor(() => expect(sentTo()).not.toBeNull())
  })

  it('a second verification waiting in another tab keeps its state: not overwritten, not spent, today\'s message', async () => {
    localStorage.setItem('KrateoSL', 'stepup.pending-state')
    localStorage.setItem('KrateoSLV', 'its-verifier')
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)

    await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
    expect(sentTo()).toBeNull()
    expect(localStorage.getItem('KrateoSL')).toBe('stepup.pending-state')
    expect(localStorage.getItem('KrateoSLV')).toBe('its-verifier')
    expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
  })

  it('the code leaves the address before any request is made', async () => {
    location.search = `?kind=oidc&code=${FOREIGN}&state=whatever`
    const replace = vi.spyOn(window.history, 'replaceState')
    const fetchMock = install()
    renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)
    await waitFor(() => expect(fetchMock).toHaveBeenCalled())

    expect(replace).toHaveBeenCalled()
    const address = String(replace.mock.calls[0][2])
    expect(address).not.toContain(FOREIGN)
    expect(address).toContain('kind=oidc')
    expect(replace.mock.invocationCallOrder[0]).toBeLessThan(fetchMock.mock.invocationCallOrder[0])
    replace.mockRestore()
  })

  it('inside a frame it starts nothing', async () => {
    const top = Object.getOwnPropertyDescriptor(window, 'top')
    Object.defineProperty(window, 'top', { configurable: true, value: {} })
    try {
      const fetchMock = install()
      renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)
      await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
      expect(sentTo()).toBeNull()
      expect(carriesCode(fetchMock, FOREIGN)).toBe(false)
    } finally {
      if (top) { Object.defineProperty(window, 'top', top) }
    }
  })

  it('the signed-out mark has no timer: it still holds long after the sign-out', async () => {
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
      localStorage.setItem(SIGNED_OUT_KEY, '1')
      vi.setSystemTime(new Date('2026-12-31T00:00:00Z'))
      install()
      renderReturn(`/auth?kind=oidc&code=${FOREIGN}&state=whatever`)
      await waitFor(() => expect(screen.getByText(MISMATCH_TEXT)).toBeTruthy())
      expect(sentTo()).toBeNull()
    } finally {
      vi.useRealTimers()
    }
  })

  describe('who is signed in', () => {
    const answer = (automatic: boolean) => {
      localStorage.setItem('KrateoSL', 'fresh')
      if (automatic) { localStorage.setItem('KrateoSLAuto', 'fresh') }
      localStorage.setItem('KrateoSLV', 'verifier')
      const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(toUrl(input).endsWith('/strategies')
        ? new Response(JSON.stringify([OIDC]), { status: 200 })
        : new Response(JSON.stringify({ accessToken: 't', user: { displayName: 'Ada Lovelace', username: 'ada' } }), { status: 200 })))
      vi.stubGlobal('fetch', fetchMock)
      renderReturn('/auth?kind=oidc&code=the-code&state=fresh')
      return fetchMock
    }

    it('the answer to the page\'s own sign-in leaves a note with the name, for the shell to show', async () => {
      answer(true)
      await waitFor(() => expect(localStorage.getItem('K_user')).not.toBeNull())
      expect(JSON.parse(sessionStorage.getItem(SIGNED_IN_NOTE_KEY)!)).toEqual({ name: 'Ada Lovelace' })
    })

    it('CONTROL: a sign-in the person started leaves none, and removes the note an earlier automatic one left', async () => {
      sessionStorage.setItem(SIGNED_IN_NOTE_KEY, JSON.stringify({ name: 'Somebody Else' }))
      answer(false)
      await waitFor(() => expect(localStorage.getItem('K_user')).not.toBeNull())
      expect(sessionStorage.getItem(SIGNED_IN_NOTE_KEY)).toBeNull()
    })
  })
})
