// @vitest-environment jsdom
/**
 * The oidc/oauth callback must explain its failures, and must NOT explain them as a password
 * problem.
 *
 * WHY THIS FILE EXISTS. `Auth.tsx` printed `Login error (${status}: ${statusText})` and a fixed
 * subtitle — "There seems to be an authentication problem using this method" — for every failure.
 * That is the same defect `loginFailureCause` was written to remove from `Login.tsx`, left in place
 * here because before authn 0.35.0 these routes answered 417/500 with no cause and there was
 * nothing to classify.
 *
 * THE ASSERTION THAT MATTERS is the unknown-4xx case. `loginFailureCauseOf` takes the flow, and the
 * whole point of that argument is that a 4xx means "you typed it wrong" on a password form and
 * never on a redirect. A unit test of the classifier cannot prove `Auth.tsx` passes `'redirect'`;
 * only rendering it can. If someone changes that argument to `'password'`, the classifier's own
 * tests all still pass and this is the file that fails.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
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

/*
 * `redirectURL` must carry the window's protocol: Auth.tsx selects the strategy with
 * `el.extensions.redirectURL.indexOf(window.location.protocol) > -1`, and jsdom serves `http:`.
 */
const GITHUB_OIDC = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth' },
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}

/** authn's failure body: a Kubernetes Status with the cause in details.causes[0].reason. */
const statusBody = (reason: string) => JSON.stringify({ details: { causes: [{ message: 'human text', reason }] } })

const toUrl = (input: RequestInfo | URL): string => {
  if (typeof input === 'string') { return input }
  return input instanceof URL ? input.href : input.url
}

const installFetchMock = (
  loginStatus: number,
  loginBody: string,
  strategies: () => Promise<Response> = () => Promise.resolve(new Response(JSON.stringify([GITHUB_OIDC]), { status: 200 })),
) => {
  const fetchMock = vi.fn((input: RequestInfo | URL, _init?: RequestInit) => {
    const url = toUrl(input)
    if (url.endsWith('/strategies')) {
      return strategies()
    }
    return Promise.resolve(new Response(loginBody, { status: loginStatus, statusText: 'Forbidden' }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

/*
 * A first callback: `beforeEach` records the state this browser sent and the entry returns it, so
 * Auth exchanges the code — which is the path under test.
 */
const renderCallback = (entry = '/auth?code=the-code&state=the-state&kind=oidc') => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <MemoryRouter initialEntries={[entry]}>
      <QueryClientProvider client={queryClient}>
        <Auth />
      </QueryClientProvider>
    </MemoryRouter>
  )
  return queryClient
}

/**
 * A return that is refused with the message, as these cases are about: right after a sign-out the page
 * does not begin a fresh sign-in by itself (that behaviour has its own file, Auth.freshSignIn.test.tsx).
 */
const renderRefused = (entry: string) => {
  localStorage.setItem('KrateoSignedOut', '1')
  return renderCallback(entry)
}

beforeEach(() => {
  catchError.mockClear()
  localStorage.clear()
  localStorage.setItem('KrateoSL', 'the-state')
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Auth callback failures', () => {
  it('a rejected authorization code says start over, and offers that as the action', async () => {
    installFetchMock(403, statusBody('AuthorizationCodeRejected'))
    renderCallback()

    // The copy appears twice on purpose — in the subtitle and as the link's label — so each is
    // asserted by role rather than by text, which would match both.
    await waitFor(() => expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy())
    expect(screen.getByText(/the code from your identity provider was refused/i)).toBeTruthy()
    // Nothing was typed, so nothing may be presented as a credential to check.
    expect(screen.queryByText(/check them and try again/i)).toBeNull()
    expect(document.body.textContent).not.toMatch(/credentials were not accepted/i)
  })

  it('a missing PKCE verifier offers to start again, without saying a code was refused', async () => {
    installFetchMock(400, statusBody('MissingCodeVerifier'))
    renderCallback()

    await waitFor(() => expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy())
    expect(screen.getByText(/could not be finished in this browser/i)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/was refused/i)
    expect(document.body.textContent).not.toMatch(/sign-in unavailable/i)
  })

  it('a request the portal could not make right says retrying will not help — not "retry shortly"', async () => {
    // MissingAuthorizationCode is unreachable from a normal callback: Auth.tsx exchanges only with a
    // non-empty ?code=. Arriving here means something between the browser and authn dropped the
    // header, and the next attempt meets the same thing.
    installFetchMock(400, statusBody('MissingAuthorizationCode'))
    renderCallback()

    await waitFor(() => expect(screen.getByText(/retrying will not help/i)).toBeTruthy())
    expect(screen.getByText('Sign-in unavailable')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/retry shortly/i)
  })

  it('the notification for a refusal carries the page\'s title and classified text, and nothing else', async () => {
    installFetchMock(403, statusBody('GroupNotAllowed'))
    renderCallback()

    await waitFor(() => expect(screen.getByText('Access not granted')).toBeTruthy())
    expect(catchError).toHaveBeenCalledTimes(1)
    const [{ description, message, status }] = catchError.mock.calls[0] as [{ description: string; message: string; status: number }]
    expect(message).toBe('Access not granted')
    expect(description).toBe('Your identity provider signed you in, but your account is not allowed into '
      + 'this control plane. Ask its owner to give you access.')
    expect(status).toBe(403)
  })

  it("authn's own failure reads as unavailable, not as the person's fault", async () => {
    installFetchMock(500, statusBody('TokenExchangeFailed'))
    renderCallback()

    await waitFor(() => expect(screen.getByText(/sign-in unavailable/i)).toBeTruthy())
    expect(screen.getByText(/not a problem with what you typed/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: /return to the login page/i })).toBeTruthy()
  })

  it('an ended sign-in (401 SessionEnded) is said once, by the page, and offers to start the sign-in again', async () => {
    installFetchMock(401, statusBody('SessionEnded'))
    renderCallback()

    await waitFor(() => expect(screen.getByText('Please sign in again.', { exact: false })).toBeTruthy())
    expect(screen.getByText('You’ve just been signed out')).toBeTruthy()
    expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy()
    expect(catchError).not.toHaveBeenCalled()
  })

  it('a blocked account (403 AccountBlocked) is said once, by the page, with only Sign out and no retry', async () => {
    installFetchMock(403, statusBody('AccountBlocked'))
    renderCallback()

    await waitFor(() => expect(screen.getByText('This account is blocked. Please contact your administrator.', { exact: false })).toBeTruthy())
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()
    expect(screen.queryByRole('link', { name: /return to the login page|start the sign-in again/i })).toBeNull()
    expect(catchError).not.toHaveBeenCalled()
    // in the frame of the other sign-in results (the centred tile page), not a bare Result
    expect(screen.getByTestId('sign-in-result')).toBeTruthy()
  })

  it('a person outside allowedGroups is told to ask for access, under its own title — not "Sign-in unavailable"', async () => {
    // The reported defect, end to end: authn 0.36.0 answered /oidc/login with 403 GroupNotAllowed
    // and this page titled it "Sign-in unavailable" with copy saying the credentials could not be
    // checked and to retry shortly. The classifier's own test cannot see the title — only this can.
    installFetchMock(403, statusBody('GroupNotAllowed'))
    renderCallback()

    await waitFor(() => expect(screen.getByText('Access not granted')).toBeTruthy())
    expect(screen.getByText(/not allowed into this control plane/i)).toBeTruthy()
    expect(screen.getByText(/ask its owner/i)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/sign-in unavailable/i)
    expect(document.body.textContent).not.toMatch(/could not check your credentials/i)
    expect(document.body.textContent).not.toMatch(/retry/i)
    expect(screen.getByRole('link', { name: /return to the login page/i })).toBeTruthy()
  })

  /*
   * authn's name guard on the callback. Unmapped, these 403s fell through to the redirect flow's
   * unknown-4xx reading: "a fault on the platform's side" — an outage, for one account that cannot be
   * admitted. authn's guidance for all three is "Tell an administrator".
   */
  it.each([
    'UsernameUnavailable',
    'SystemGroupNotAllowed',
    'PlatformGroupNotAllowed',
  ])('%s says the sign-in worked and this account needs an administrator — no retry, no restart', async (reason) => {
    installFetchMock(403, statusBody(reason))
    renderCallback()

    await waitFor(() => expect(screen.getByText('Sign-in unavailable')).toBeTruthy())
    expect(screen.getByText(/your sign-in worked, but this account cannot be admitted as it is set up/i)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/fault on the platform|retry shortly|check them/i)
    // Starting over returns the same refusal, so it is not offered.
    expect(screen.queryByRole('link', { name: /start the sign-in again/i })).toBeNull()
    expect(screen.getByRole('link', { name: /return to the login page/i })).toBeTruthy()
    // Not a restart, so the notification is raised — and it carries the cause.
    expect(catchError).toHaveBeenCalledTimes(1)
    const [{ description, message }] = catchError.mock.calls[0] as [{ description: string; message: string }]
    expect(message).toBe('Sign-in unavailable')
    expect(description).toMatch(/^Your sign-in worked/)
    expect(description).not.toContain(reason)
  })

  it('an UNKNOWN 4xx cause does not become "check your password" — this is what proves the redirect flow is passed', async () => {
    // A cause newer than our classifier, on a 403. Read as a password form this falls through to
    // retype; read as a redirect it escalates. Auth.tsx must produce the second.
    installFetchMock(403, statusBody('SomeCauseAddedIn2028'))
    renderCallback()

    await waitFor(() => expect(screen.getByText(/not a problem with what you typed/i)).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/check them and try again/i)
    expect(document.body.textContent).not.toMatch(/credentials were not accepted/i)
  })

  it('never shows the raw status line that this change replaced', async () => {
    installFetchMock(403, statusBody('AuthorizationCodeRejected'))
    renderCallback()

    await waitFor(() => expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/Login error \(403/)
  })

  // AuthorizationCodeRejected, MissingCodeVerifier, TokenExpired: attempts that did not finish.
  // The callback's own restarts (no code, a state mismatch) never toasted; these now match them.
  it.each([
    ['AuthorizationCodeRejected', 403],
    ['MissingCodeVerifier', 400],
    ['TokenExpired', 403],
  ])('a restart from the exchange (%s) raises NO error toast — the <Result> is the whole message', async (reason, status) => {
    installFetchMock(status, statusBody(reason))
    renderCallback()
    await waitFor(() => expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy())
    expect(screen.getByText('Sign-in not completed')).toBeTruthy()
    expect(catchError).not.toHaveBeenCalled()
  })

  it('a non-restart from the exchange still notifies, with the title and the classified text plus its cause', async () => {
    installFetchMock(500, statusBody('TokenExchangeFailed'))
    renderCallback()

    await waitFor(() => expect(screen.getByText('Sign-in unavailable')).toBeTruthy())
    expect(catchError).toHaveBeenCalledTimes(1)
    const [{ description, message }] = catchError.mock.calls[0] as [{ description: string; message: string }]
    expect(message).toBe('Sign-in unavailable')
    expect(description).not.toMatch(/TokenExchangeFailed/)
    expect(`${message} ${description}`).not.toMatch(/Login error/)
  })

  it('the strategy name is ENCODED in the exchange URL — /, ?, & and % survive as one name', async () => {
    // Raw, `a&b` asks authn for config `a`, `?` and `/` reshape the query, and `%` starts an escape.
    const name = 'team/a?b&c%d'
    const fetchMock = installFetchMock(200, JSON.stringify({}), () => Promise.resolve(
      new Response(JSON.stringify([{ ...GITHUB_OIDC, name }]), { status: 200 })
    ))
    renderCallback()

    await waitFor(() => expect(fetchMock.mock.calls.some(([input]) => toUrl(input).includes('/oidc/github'))).toBe(true))
    const exchange = fetchMock.mock.calls.map(([input]) => toUrl(input)).find((url) => url.includes('/oidc/github'))!
    const parsed = new URL(exchange)
    expect(parsed.pathname).toBe('/oidc/github')
    expect([...parsed.searchParams.keys()]).toEqual(['name'])
    expect(parsed.searchParams.get('name')).toBe(name)
  })

  it('a body that is not authn\'s shape still explains itself rather than throwing', async () => {
    // A proxy answering the callback with HTML. The classifier takes `unknown` and never throws;
    // on a redirect flow a 4xx with no cause escalates.
    installFetchMock(403, '<html>403 Forbidden</html>')
    renderCallback()

    await waitFor(() => expect(screen.getByText(/not a problem with what you typed/i)).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/check them and try again/i)
  })

  // THE CALLBACK THAT CARRIES NO CODE. It used to spin on "Authentication in progress..." forever.

  it('a cancelled consent (?error=access_denied) stops spinning, says so plainly, and offers to start again', async () => {
    const fetchMock = installFetchMock(200, '{}')
    localStorage.setItem('KrateoSL', 'the-state')
    localStorage.setItem('KrateoSLV', 'the-verifier')
    renderCallback('/auth?error=access_denied&error_description=User%20cancelled&state=the-state&kind=oidc')

    await waitFor(() => expect(screen.getByText('Sign-in not completed')).toBeTruthy())
    expect(screen.getByText(/canceled or declined at your identity provider/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy()
    expect(screen.queryByText(/authentication in progress/i)).toBeNull()
    expect(document.body.textContent).not.toMatch(/sign-in unavailable|platform/i)
    // The attempt is over: its state and verifier are spent, so no later callback can present them.
    expect(localStorage.getItem('KrateoSL')).toBeNull()
    expect(localStorage.getItem('KrateoSLV')).toBeNull()
    // Nothing was exchanged — there was no code — and no error toast for pressing Cancel.
    expect(fetchMock.mock.calls.some(([input]) => toUrl(input).includes('/oidc/'))).toBe(false)
    expect(catchError).not.toHaveBeenCalled()
  })

  it('the IdP\'s error_description is never rendered — not as markup, not as text', async () => {
    // Free text from the URL: any link can write it. Rendering it would let a sender print a message
    // of their choosing on the portal's own origin.
    installFetchMock(200, '{}')
    const hostile = '<b>Your account is locked. Call 555-0100</b>'
    renderCallback(`/auth?error=access_denied&error_description=${encodeURIComponent(hostile)}&kind=oidc`)

    await waitFor(() => expect(screen.getByText('Sign-in not completed')).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/555-0100|account is locked/i)
    expect(document.body.querySelector('b')).toBeNull()
  })

  it('a refused request (?error=invalid_scope) is configuration: tell an administrator, no retry', async () => {
    installFetchMock(200, '{}')
    renderCallback('/auth?error=invalid_scope&kind=oidc')

    await waitFor(() => expect(screen.getByText('Sign-in unavailable')).toBeTruthy())
    expect(screen.getByText(/retrying will not help/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: /return to the login page/i })).toBeTruthy()
  })

  it('an IdP that is temporarily unavailable gets "start again in a moment"', async () => {
    installFetchMock(200, '{}')
    renderCallback('/auth?error=temporarily_unavailable&kind=oidc')

    await waitFor(() => expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy())
    expect(screen.getByText(/start the sign-in again in a moment/i)).toBeTruthy()
  })

  it('/auth opened with a state and no code (a trip that came back empty) stops spinning and says there is nothing to finish', async () => {
    installFetchMock(200, '{}')
    renderCallback('/auth?state=the-state&kind=oidc')

    await waitFor(() => expect(screen.getByText(/no sign-in to finish here/i)).toBeTruthy())
    expect(screen.queryByText(/authentication in progress/i)).toBeNull()
  })

  // THE CALLBACK CARRYING A CODE THE PAGE WILL NOT EXCHANGE. Both used to spin forever.

  it('a state mismatch is refused without exchanging the code, says start again, and spends the stored state', async () => {
    // An older tab finishing after a newer attempt replaced the state, or a callback link opened
    // twice: the callback cannot be tied to a sign-in this browser started.
    const fetchMock = installFetchMock(200, '{}')
    localStorage.setItem('KrateoSL', 'the-state-this-browser-sent')
    localStorage.setItem('KrateoSLV', 'the-verifier')
    renderRefused('/auth?code=the-code&state=some-other-state&kind=oidc')

    await waitFor(() => expect(screen.getByText('Sign-in not completed')).toBeTruthy())
    expect(screen.getByText(/wasn’t started in this browser/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy()
    expect(screen.queryByText(/authentication in progress/i)).toBeNull()
    expect(localStorage.getItem('KrateoSL')).toBeNull()
    expect(localStorage.getItem('KrateoSLV')).toBeNull()
    expect(catchError).not.toHaveBeenCalled()
    // Give any re-run of the effect its chance: with the state now spent, a second pass must still
    // not fall into the unvalidated branch and exchange the code it just refused.
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(fetchMock.mock.calls.some(([input]) => toUrl(input).includes('/oidc/'))).toBe(false)
  })

  describe.each([
    { kind: 'oidc', name: 'github', path: '/oidc/github' },
    { kind: 'oauth', name: 'github-oauth', path: '/oauth/github' },
  ])('$kind callback requires a recorded, matching state', ({ kind, name, path }) => {
    const strategy = { ...GITHUB_OIDC, kind, name, path }
    const install = () => installFetchMock(200, JSON.stringify({ accessToken: 't' }), () => Promise.resolve(new Response(JSON.stringify([strategy]), { status: 200 })))
    const exchanged = (fetchMock: ReturnType<typeof install>) => fetchMock.mock.calls.some(([input]) => toUrl(input).includes(path))
    const expectRefused = async (fetchMock: ReturnType<typeof install>) => {
      await waitFor(() => expect(screen.getByText('Sign-in not completed')).toBeTruthy())
      expect(screen.getByText(/wasn’t started in this browser/i)).toBeTruthy()
      expect(catchError).not.toHaveBeenCalled()
      expect(localStorage.getItem('KrateoSL')).toBeNull()
      expect(localStorage.getItem('KrateoSLV')).toBeNull()
      await new Promise((resolve) => { setTimeout(resolve, 50) })
      expect(exchanged(fetchMock)).toBe(false)
    }

    it('the first callback exchanges the code with the recorded verifier and spends both keys', async () => {
      const fetchMock = install()
      localStorage.setItem('KrateoSLV', 'the-verifier')
      renderCallback(`/auth?code=the-code&state=the-state&kind=${kind}`)

      await waitFor(() => expect(exchanged(fetchMock)).toBe(true))
      const call = fetchMock.mock.calls.find(([input]) => toUrl(input).includes(path))!
      expect((call[1]?.headers as Record<string, string> | undefined)?.['X-Code-Verifier']).toBe('the-verifier')
      expect(localStorage.getItem('KrateoSL')).toBeNull()
      expect(localStorage.getItem('KrateoSLV')).toBeNull()
    })

    it('a reloaded callback (nothing recorded) is refused without an exchange', async () => {
      const fetchMock = install()
      localStorage.clear()
      renderRefused(`/auth?code=the-code&state=the-state&kind=${kind}`)
      await expectRefused(fetchMock)
    })

    it('a second tab, after the first spent the keys and signed in, leaves that session alone and exchanges nothing', async () => {
      // The first tab's exchange is the CONTROL: the same spy saw the code go out once, so "nothing" below is not a blind spy.
      const fetchMock = install()
      localStorage.setItem('KrateoSLV', 'the-verifier')
      renderCallback(`/auth?code=the-code&state=the-state&kind=${kind}`)
      await waitFor(() => expect(exchanged(fetchMock)).toBe(true))
      cleanup()
      fetchMock.mockClear()
      // What this case used to say, a refusal, now depends on whether a session is open: it is (the first tab's), so the
      // page says so and changes nothing. The refusal itself, with no session, is the case above.
      renderRefused(`/auth?code=the-code&state=the-state&kind=${kind}`)
      await waitFor(() => expect(screen.getByText(/already signed in/i)).toBeTruthy())
      expect(exchanged(fetchMock)).toBe(false)
      expect(localStorage.getItem('K_user')).not.toBeNull()
      expect(catchError).not.toHaveBeenCalled()
    })

    it('a callback with no state parameter is refused without an exchange', async () => {
      const fetchMock = install()
      renderRefused(`/auth?code=the-code&kind=${kind}`)
      await expectRefused(fetchMock)
    })

    it('a callback with no state parameter and nothing recorded is refused without an exchange', async () => {
      const fetchMock = install()
      localStorage.clear()
      renderRefused(`/auth?code=the-code&kind=${kind}`)
      await expectRefused(fetchMock)
    })

    it('a mismatched state is refused without an exchange', async () => {
      const fetchMock = install()
      renderRefused(`/auth?code=the-code&state=another-state&kind=${kind}`)
      await expectRefused(fetchMock)
    })
  })

  it('a refused code stays refused when /strategies refetches and the effect runs again', async () => {
    // The first run spends the stored state and refuses the mismatch. Anything that re-runs the
    // effect afterwards — here a /strategies refetch that returns a changed list, as a focus refetch
    // can — finds NO state, and without a once-only guard would take the unvalidated branch and
    // exchange the very code it just refused.
    const fetchMock = installFetchMock(200, '{}')
    localStorage.setItem('KrateoSL', 'the-state-this-browser-sent')
    // Right after a sign-out, so the mismatch is a message and not a fresh sign-in (the fresh one has its own case in Auth.freshSignIn.test.tsx).
    const queryClient = renderRefused('/auth?code=the-code&state=some-other-state&kind=oidc')

    await waitFor(() => expect(screen.getByText('Sign-in not completed')).toBeTruthy())
    fetchMock.mockImplementation((input: RequestInfo | URL) => Promise.resolve(toUrl(input).endsWith('/strategies')
      ? new Response(JSON.stringify([GITHUB_OIDC, { ...GITHUB_OIDC, name: 'another' }]), { status: 200 })
      : new Response('{}', { status: 200 })))
    await queryClient.refetchQueries()
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(fetchMock.mock.calls.filter(([input]) => toUrl(input).endsWith('/strategies')).length).toBeGreaterThan(1)
    expect(fetchMock.mock.calls.some(([input]) => toUrl(input).includes('/oidc/'))).toBe(false)
  })

  it('a code with no matching strategy escalates with the platform-fault copy and its cause', async () => {
    // /strategies offers only an oidc method; the callback says oauth.
    const fetchMock = installFetchMock(200, '{}')
    renderCallback('/auth?code=the-code&state=the-state&kind=oauth')

    await waitFor(() => expect(screen.getByText('Sign-in unavailable')).toBeTruthy())
    expect(screen.getByText(/retrying will not help/i)).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/retry shortly/i)
    expect(screen.queryByText(/authentication in progress/i)).toBeNull()
    expect(catchError).toHaveBeenCalledTimes(1)
    const [{ description, message }] = catchError.mock.calls[0] as [{ description: string; message: string }]
    expect(message).toBe('Sign-in unavailable')
    expect(description).not.toMatch(/NoMatchingStrategy/)
    expect(fetchMock.mock.calls.some(([input]) => /\/(oidc|oauth)\//.test(toUrl(input)))).toBe(false)
  })

  it('an expired ID token (TokenExpired) offers to start again, and names the clocks if it repeats', async () => {
    installFetchMock(403, statusBody('TokenExpired'))
    renderCallback()

    await waitFor(() => expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy())
    expect(screen.getByText('Sign-in not completed')).toBeTruthy()
    expect(screen.getByText(/clocks of this platform and your identity provider disagree/i)).toBeTruthy()
  })

  // /strategies FAILING ON A CALLBACK THAT CARRIES A CODE.

  it('a gateway 503 on /strategies is a restart worth trying in a moment, and spends the stored state', async () => {
    const fetchMock = installFetchMock(200, '{}', () => Promise.resolve(new Response('<html>503</html>', { status: 503 })))
    localStorage.setItem('KrateoSL', 'the-state')
    localStorage.setItem('KrateoSLV', 'the-verifier')
    renderCallback('/auth?code=the-code&state=the-state&kind=oidc')

    await waitFor(() => expect(screen.getByText('Sign-in not completed')).toBeTruthy())
    expect(screen.getByText(/did not answer just now/i)).toBeTruthy()
    expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/there seems to be an authentication problem/i)
    expect(localStorage.getItem('KrateoSL')).toBeNull()
    expect(localStorage.getItem('KrateoSLV')).toBeNull()
    expect(catchError).not.toHaveBeenCalled()
    expect(fetchMock.mock.calls.some(([input]) => toUrl(input).includes('/oidc/'))).toBe(false)
  })

  it('an unreachable authn (the fetch rejects) is a restart too', async () => {
    installFetchMock(200, '{}', () => Promise.reject(new TypeError('Failed to fetch')))
    renderCallback()

    await waitFor(() => expect(screen.getByText(/did not answer just now/i)).toBeTruthy())
    expect(screen.getByRole('link', { name: /start the sign-in again/i })).toBeTruthy()
  })

  it.each([
    ['a 404', () => Promise.resolve(new Response('not found', { status: 404 })), 'StrategiesHTTP404'],
    ['a 200 that is not a list', () => Promise.resolve(new Response('{"kind":"Status"}', { status: 200 })), 'StrategiesUnusable'],
  ])('%s on /strategies is the install\'s: platform-fault copy with its cause', async (_label, strategies, reason) => {
    localStorage.setItem('KrateoSL', 'the-state')
    installFetchMock(200, '{}', strategies)
    renderCallback('/auth?code=the-code&state=the-state&kind=oidc')

    await waitFor(() => expect(screen.getByText('Sign-in unavailable')).toBeTruthy())
    expect(screen.getByText(/retrying will not help/i)).toBeTruthy()
    expect(localStorage.getItem('KrateoSL')).toBeNull()
    expect(catchError).toHaveBeenCalledTimes(1)
    const [{ description }] = catchError.mock.calls[0] as [{ description: string }]
    expect(description).not.toContain(reason)
  })
})
