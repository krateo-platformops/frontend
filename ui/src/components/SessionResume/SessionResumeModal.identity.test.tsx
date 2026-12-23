// @vitest-environment jsdom
/**
 * Who is signing back in (FE-D3): the session that expired belonged to this person, so the dialog shows them,
 * keeps the username read-only, says what is kept, and offers one way out ("Not you? Sign out").
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { invalidateAccessTokenCache } from '../../utils/getAccessToken'
import { __resetSessionResume, raiseSessionExpired } from '../../utils/sessionResume'

import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../utils/logout', () => ({ forceLogout: vi.fn(() => Promise.resolve()) }))
const { forceLogout } = await import('../../utils/logout')

const BASIC = { kind: 'basic', name: 'basic', path: '/basic/login' }
const OIDC = { graphics: { displayName: 'Sign in with Acme' }, kind: 'oidc', name: 'acme', path: '/oidc/acme' }

const installStrategies = (strategies: unknown[]) => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(strategies), { status: 200 }))))
}

const open = async () => {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionResumeModal />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  act(() => { void raiseSessionExpired() })
  await act(async () => { await Promise.resolve() })
  await screen.findByRole('dialog')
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
  invalidateAccessTokenCache()
  localStorage.clear()
  localStorage.setItem('K_user', JSON.stringify({ groups: [], user: { displayName: 'Alex Rivera', username: 'alex' } }))
  vi.mocked(forceLogout).mockClear()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('the session-expired dialog knows who is signing back in', () => {
  it('shows the person, keeps Username read-only with their name in it, and says what is kept', async () => {
    installStrategies([BASIC])
    await open()
    expect(await screen.findByText('Alex Rivera')).toBeTruthy()
    expect(screen.getByText('Signing in again as this account')).toBeTruthy()
    const username = await screen.findByLabelText('Username')
    expect((username as HTMLInputElement).value).toBe('alex')
    expect((username as HTMLInputElement).readOnly).toBe(true)
    expect(screen.getByText('Your page and what you were doing stay as they are.')).toBeTruthy()
  })

  it('"Not you? Sign out" is the hard sign-out, in one word', async () => {
    installStrategies([BASIC])
    await open()
    fireEvent.click(await screen.findByRole('button', { name: 'Not you? Sign out' }))
    expect(forceLogout).toHaveBeenCalledWith('/login', { force: true })
    expect(screen.queryByText(/log ?out/i)).toBeNull()
  })

  it('with single sign-on only: no username to show, says the page stays as it is (the sign-in opens in a window), and "Sign out instead"', async () => {
    installStrategies([OIDC])
    await open()
    expect(await screen.findByText('Your page and what you were doing stay as they are.')).toBeTruthy()
    expect(screen.queryByText('Signing in again as this account')).toBeNull()
    expect(screen.getByRole('button', { name: 'Sign out instead' })).toBeTruthy()
  })
  const signOutButtons = () => screen.getAllByRole('button').filter((button) => /sign out|log out/i.test(button.textContent ?? ''))

  it('has exactly one way to sign out in each form of the dialog', async () => {
    installStrategies([BASIC])
    await open()
    await screen.findByLabelText('Username')
    expect(signOutButtons().map((button) => button.textContent)).toEqual(['Not you? Sign out'])
    cleanup()
    __resetSessionResume()
    installStrategies([BASIC, OIDC])
    await open()
    await screen.findByLabelText('Username')
    expect(signOutButtons().map((button) => button.textContent)).toEqual(['Not you? Sign out'])
    cleanup()
    __resetSessionResume()
    installStrategies([OIDC])
    await open()
    await screen.findByText('Your page and what you were doing stay as they are.')
    expect(signOutButtons().map((button) => button.textContent)).toEqual(['Sign out instead'])
  })

  it('keeps the one sign-out when the sign-in methods cannot be read', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    await open()
    await screen.findByText('We can’t reach the sign-in service')
    expect(signOutButtons()).toHaveLength(1)
  })

  it('says once, with the time, what the sign-in service answered, and offers to try again', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response('{}', { status: 503 })))
    vi.stubGlobal('fetch', fetchMock)
    await open()
    await screen.findByText(/The service answered with HTTP 503 at /)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
  })

  it('says nothing answered when the service gave no answer at all', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))))
    await open()
    await screen.findByText(/The service did not answer at /)
  })
})
