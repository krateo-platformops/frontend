// @vitest-environment jsdom
/**
 * The session-resume surface shares the sign-in limit: an authn that never answers is named after a few
 * seconds, and after the limit the surface shows what it already shows for an unreachable service.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { invalidateAccessTokenCache } from '../../utils/getAccessToken'
import { __resetSessionResume, raiseSessionExpired } from '../../utils/sessionResume'
import { SIGN_IN_LIMIT_MS, SIGN_IN_SLOW_MS } from '../../utils/signInLimit'

import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../utils/logout', () => ({ forceLogout: vi.fn(() => Promise.resolve()) }))

const SLOW = /isn’t answering yet/
const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))
const never = () => new Promise<Response>(() => undefined)
const advance = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms) })

const open = async () => {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionResumeModal />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  act(() => { void raiseSessionExpired() })
  await advance(0)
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
  vi.useFakeTimers({ shouldAdvanceTime: true })
  __resetSessionResume()
  invalidateAccessTokenCache()
  localStorage.clear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('SessionResumeModal: authn gets no answer', () => {
  it('names the wait, then shows the unreachable alert', async () => {
    vi.stubGlobal('fetch', vi.fn(never))
    await open()
    await advance(SIGN_IN_SLOW_MS)
    expect(screen.getByText(SLOW)).toBeTruthy()
    await advance(SIGN_IN_LIMIT_MS)
    expect(screen.getByText('Unable to reach the authentication service. Retry in a moment, or sign out.')).toBeTruthy()
    expect(screen.queryByText(SLOW)).toBeNull()
  })

  it('puts Try again (the main button) and Sign out side by side, with the code line below them', async () => {
    vi.stubGlobal('fetch', vi.fn(never))
    await open()
    await advance(SIGN_IN_LIMIT_MS)
    const retry = screen.getByRole('button', { name: 'Try again' })
    const signOut = screen.getByRole('button', { name: 'Sign out' })
    expect(retry.className).toContain('ant-btn-primary')
    expect(retry.parentElement).toBe(signOut.parentElement)
    expect(retry.parentElement?.nextElementSibling?.textContent).toMatch(/did not answer/)
    expect(screen.getAllByRole('button', { name: 'Sign out' })).toHaveLength(1)
  })

  it('a sign-in that never ends names the wait, then fails once and is not sent again', async () => {
    const fetchMock = vi.fn((input: RequestInfo | URL) => (toUrl(input).endsWith('/strategies')
      ? Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }])))
      : never()))
    vi.stubGlobal('fetch', fetchMock)
    await open()
    await advance(0)
    const [user, password] = Array.from(document.querySelectorAll<HTMLInputElement>('[role="dialog"] input'))
    fireEvent.change(user, { target: { value: 'jordan' } })
    fireEvent.change(password, { target: { value: 'pw' } })
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    await advance(100)
    await advance(SIGN_IN_SLOW_MS)
    expect(screen.getByText(SLOW)).toBeTruthy()
    await advance(SIGN_IN_LIMIT_MS)
    expect(screen.getByText('Could not reach the authentication service, please retry.')).toBeTruthy()
    await advance(SIGN_IN_LIMIT_MS * 3)
    expect(fetchMock.mock.calls.filter(([input]) => !toUrl(input as RequestInfo).endsWith('/strategies'))).toHaveLength(1)
  })
})
