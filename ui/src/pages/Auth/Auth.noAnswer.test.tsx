// @vitest-environment jsdom
/**
 * The callback page, coming back from a company's sign-in, when authn never answers.
 *
 * Both of its reads used to leave "Authentication in progress..." for as long as the browser waited. Now: after a
 * few seconds the page says the service isn't answering yet and goes on waiting; after the limit the call is
 * aborted and the page shows the restart it has for an unfinished sign-in, with "Start the sign-in again", which
 * leaves for the login page. The code is redeemed ONCE, so the exchange is never sent a second time.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { SIGN_IN_LIMIT_MS, SIGN_IN_SLOW_MS } from '../../utils/signInLimit'

import Auth from './Auth'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../hooks/useCatchError', () => ({ default: () => ({ catchError: vi.fn() }) }))

const OIDC = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth' },
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}
const SLOW = /isn’t answering yet/
const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))
const isStrategies = (input: RequestInfo | URL) => toUrl(input).endsWith('/strategies')
const never = () => new Promise<Response>(() => undefined)
const strategiesOk = () => Promise.resolve(new Response(JSON.stringify([OIDC])))

const renderCallback = () => {
  render(
    <MemoryRouter initialEntries={['/auth?code=the-code&state=the-state&kind=oidc']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Routes>
          <Route element={<Auth />} path='/auth' />
          <Route element={<p>the login page</p>} path='/login' />
        </Routes>
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

beforeEach(() => {
  vi.useFakeTimers({ shouldAdvanceTime: true })
  localStorage.clear()
  localStorage.setItem('KrateoSL', 'the-state')
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('the callback: the strategies read gets no answer', () => {
  it('says it is still waiting, then shows the restart, whose link leaves for the login page', async () => {
    const fetchMock = vi.fn(never)
    vi.stubGlobal('fetch', fetchMock)
    renderCallback()
    expect(screen.queryByText(SLOW)).toBeNull()

    await advance(SIGN_IN_SLOW_MS)
    expect(screen.getByText(SLOW)).toBeTruthy()
    expect(screen.getByText('Authentication in progress...')).toBeTruthy()

    await advance(SIGN_IN_LIMIT_MS - SIGN_IN_SLOW_MS)
    expect(screen.queryByText(SLOW)).toBeNull()
    expect(document.querySelector('.ant-result')?.textContent).toMatch(/did not answer just now/)

    act(() => { screen.getByRole('link', { name: 'Start the sign-in again' }).click() })
    expect(screen.getByText('the login page')).toBeTruthy()
  })
})

describe('the callback: the exchange of the code gets no answer', () => {
  const exchanges = (fetchMock: ReturnType<typeof vi.fn>) => fetchMock.mock.calls.filter(([input]) => !isStrategies(input as RequestInfo))

  it('says it is still waiting, then shows the restart — and sends the code once', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => (isStrategies(input) ? strategiesOk() : never()))
    vi.stubGlobal('fetch', fetchMock)
    renderCallback()

    await advance(SIGN_IN_SLOW_MS)
    expect(exchanges(fetchMock)).toHaveLength(1)
    expect(screen.getByText(SLOW)).toBeTruthy()

    await advance(SIGN_IN_LIMIT_MS)
    expect(screen.queryByText(SLOW)).toBeNull()
    expect(document.querySelector('.ant-result')?.textContent).toMatch(/did not answer just now/)
    expect(localStorage.getItem('K_user')).toBeNull()

    await advance(SIGN_IN_LIMIT_MS * 3)
    expect(exchanges(fetchMock)).toHaveLength(1)

    act(() => { screen.getByRole('link', { name: 'Start the sign-in again' }).click() })
    expect(screen.getByText('the login page')).toBeTruthy()
  })

  it('a late answer still signs the person in, and the notice goes', async () => {
    let answer: (response: Response) => void = () => undefined
    vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (isStrategies(input)
      ? strategiesOk()
      : new Promise<Response>((resolve) => { answer = resolve }))))
    renderCallback()
    await advance(SIGN_IN_SLOW_MS + 1000)
    expect(screen.getByText(SLOW)).toBeTruthy()

    answer(new Response(JSON.stringify({ accessToken: 'tok', user: { username: 'ada' } })))
    await advance(0)
    expect(JSON.parse(localStorage.getItem('K_user') ?? '{}')).toMatchObject({ accessToken: 'tok' })
    expect(screen.queryByText(SLOW)).toBeNull()
  })
})
