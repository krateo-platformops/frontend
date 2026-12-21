// @vitest-environment jsdom
/**
 * A sign-in service that accepts the connection and never answers.
 *
 * It used to leave the page on its loading placeholder for as long as the browser waited. Now: after a few
 * seconds the page says it is still waiting and keeps waiting (a late answer still draws the form); after the
 * limit it shows the failure it has for an unreachable service, with its way to try again. The credential
 * sign-in gets the same, and is never sent a second time on its own.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { SIGN_IN_LIMIT_MS, SIGN_IN_SLOW_MS } from '../../utils/signInLimit'

import Login from './Login'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const BASIC = [{ kind: 'basic', name: 'basic', path: '/basic/login' }]
const SLOW = /isn’t answering yet/
const never = () => new Promise<Response>(() => undefined)
const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))
const isStrategies = (input: RequestInfo | URL) => toUrl(input).endsWith('/strategies')

const renderLogin = () => {
  render(
    <App>
      <MemoryRouter initialEntries={['/login']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
}

const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => { vi.useFakeTimers({ shouldAdvanceTime: true }) })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  localStorage.clear()
})

describe('Login: the strategies read gets no answer', () => {
  it('says it is still waiting, then shows the unreachable failure with its way to try again', async () => {
    vi.stubGlobal('fetch', vi.fn(never))
    renderLogin()
    expect(screen.queryByText(SLOW)).toBeNull()

    await advance(SIGN_IN_SLOW_MS)
    expect(screen.getByText(SLOW)).toBeTruthy()
    expect(document.querySelector('.ant-skeleton')).not.toBeNull()

    await advance(SIGN_IN_LIMIT_MS - SIGN_IN_SLOW_MS)
    expect(screen.queryByText(SLOW)).toBeNull()
    expect(document.querySelector('.ant-result')?.textContent).toMatch(/sign-in service did not answer just now/)
    expect(screen.getByRole('link', { name: 'Start the sign-in again' })).toBeTruthy()
  })

  it('the link tries again: the placeholder comes back, then the notice, and a late answer draws the form', async () => {
    let answer: (response: Response) => void = () => undefined
    const fetchMock = vi.fn((_input: RequestInfo | URL) => (fetchMock.mock.calls.length === 1
      ? never()
      : new Promise<Response>((resolve) => { answer = resolve })))
    vi.stubGlobal('fetch', fetchMock)
    renderLogin()
    await advance(SIGN_IN_LIMIT_MS)
    expect(document.querySelector('.ant-result')).not.toBeNull()
    expect(document.querySelector('.ant-skeleton')).toBeNull()

    act(() => { screen.getByRole('link', { name: 'Start the sign-in again' }).click() })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(document.querySelector('.ant-result')).toBeNull()
    expect(document.querySelector('.ant-skeleton')).not.toBeNull()
    expect(screen.queryByText(SLOW)).toBeNull()

    await advance(SIGN_IN_SLOW_MS)
    expect(screen.getByText(SLOW)).toBeTruthy()

    answer(new Response(JSON.stringify(BASIC)))
    await advance(0)
    expect(await screen.findByLabelText('Username')).toBeTruthy()
    expect(screen.queryByText(SLOW)).toBeNull()
  })

  it('a late answer still draws the form, and the notice goes', async () => {
    let answer: (response: Response) => void = () => undefined
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => {
      answer = resolve
    })))
    renderLogin()
    await advance(SIGN_IN_SLOW_MS + 1000)
    expect(screen.getByText(SLOW)).toBeTruthy()

    answer(new Response(JSON.stringify(BASIC)))
    await advance(0)
    expect(await screen.findByLabelText('Username')).toBeTruthy()
    expect(screen.queryByText(SLOW)).toBeNull()
  })

  it('a refused connection shows the same failure at once, with no waiting notice', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    renderLogin()
    await advance(0)
    expect(document.querySelector('.ant-result')?.textContent).toMatch(/sign-in service did not answer just now/)
    expect(screen.queryByText(SLOW)).toBeNull()
  })

  it('an error status reads as an install fault, as before', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('nope', { status: 404 }))))
    renderLogin()
    await advance(0)
    expect(document.querySelector('.ant-result')?.textContent).toMatch(/fault on the platform/)
  })
})

describe('Login: the credential sign-in gets no answer', () => {
  it('says it is still waiting, then fails as no answer — and sends the credentials once', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => (isStrategies(input) ? Promise.resolve(new Response(JSON.stringify(BASIC))) : never()))
    vi.stubGlobal('fetch', fetchMock)
    renderLogin()
    fireEvent.change(await screen.findByLabelText('Username'), { target: { value: 'ada' } })
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: /sign in/i }))

    await advance(SIGN_IN_SLOW_MS)
    expect(screen.getByText(SLOW)).toBeTruthy()

    await advance(SIGN_IN_LIMIT_MS)
    expect(document.querySelector('.ant-result')?.textContent).toMatch(/could not check your credentials/)
    expect(screen.getByRole('link', { name: 'Start the sign-in again' })).toBeTruthy()
    await advance(SIGN_IN_LIMIT_MS * 3)
    expect(fetchMock.mock.calls.filter(([input]) => !isStrategies(input as RequestInfo))).toHaveLength(1)
  })
})
