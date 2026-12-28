// @vitest-environment jsdom
/**
 * The sign-in page and the sign-in-again window say the same thing for the same answer of authn: the same
 * title and sentence, at the form that was submitted. The window used to read every other 403 as
 * "wrong username or password" (a username authn will not issue, to a person whose password was right).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Login from '../../pages/Login/Login'
import { invalidateAccessTokenCache } from '../../utils/getAccessToken'
import { __resetSessionResume, raiseSessionExpired } from '../../utils/sessionResume'

import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../utils/logout', () => ({ forceLogout: vi.fn(() => Promise.resolve()) }))

const STRATEGIES = [{ kind: 'basic', path: '/basic/login' }, { graphics: { displayName: 'Directory' }, kind: 'ldap', name: 'company', path: '/ldap/login' }]
const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

const answer = (status: number, reason: string | null, headers: Record<string, string> = {}) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (toUrl(input).endsWith('/strategies')
    ? Promise.resolve(new Response(JSON.stringify(STRATEGIES), { status: 200 }))
    : Promise.resolve(new Response(JSON.stringify(reason === null ? {} : { details: { causes: [{ reason }] } }), { headers, status })))))
}

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false } } })

/* Submit the LAST form (the directory) and return what that form then says. */
const said = async (): Promise<{ text: string; password: string }> => {
  const button = await screen.findByRole('button', { name: 'Directory' })
  const form = button.closest('form')!
  const name = form.querySelector<HTMLInputElement>('input:not([type=password])')!
  if (!name.readOnly) { fireEvent.change(name, { target: { value: 'ada' } }) }
  const password = form.querySelector<HTMLInputElement>('input[type=password]')!
  fireEvent.change(password, { target: { value: 'typed' } })
  fireEvent.click(button)
  await waitFor(() => { expect(form.querySelector('[role="alert"]')).not.toBeNull() })
  return { password: password.value, text: form.querySelector('[role="alert"]')!.textContent ?? '' }
}

const onThePage = async () => {
  render(
    <App>
      <MemoryRouter initialEntries={['/login']}>
        <QueryClientProvider client={client()}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
  return said()
}

const inTheWindow = async () => {
  localStorage.setItem('K_user', JSON.stringify({ accessToken: 'old', user: { username: 'ada' } }))
  render(
    <MemoryRouter>
      <QueryClientProvider client={client()}>
        <SessionResumeModal />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  act(() => { void raiseSessionExpired() })
  return said()
}

const ANSWERS: [number, string | null][] = [
  [403, 'InvalidCredentials'],
  [403, null],
  [403, 'UsernameUnavailable'],
  [403, 'GroupNotAllowed'],
  [403, 'UserDisabled'],
  [403, 'AccountBlocked'],
  [403, 'CredentialRefused'],
  [403, 'SecondFactorRequired'],
  [403, 'SignInMethodNotAllowed'],
  [300, 'AmbiguousUser'],
  [401, 'SessionEnded'],
  [404, 'LDAPConfigNotFound'],
  [500, 'LDAPBindFailed'],
  [500, 'LDAPSearchFailed'],
  [500, 'LDAPUnavailable'],
  [500, 'LDAPConfigInvalid'],
  [500, null],
  [503, null],
  // Nothing authn sends for a password (something in front of it answers these): not the person's typing.
  [400, null],
  [429, null],
]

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
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('one answer of authn, one sentence on both surfaces', () => {
  it.each(ANSWERS)('%i %s', async (status, reason) => {
    answer(status, reason)
    const page = await onThePage()
    cleanup()
    document.body.innerHTML = ''
    localStorage.clear()
    const window_ = await inTheWindow()

    expect(window_.text).toBe(page.text)
    expect(window_.password).toBe(page.password)
    expect(window_.text.includes('Wrong username or password')).toBe(reason === 'InvalidCredentials' || (status === 403 && reason === null))
  })

  it('a 429 that names a wait says that wait, on both', async () => {
    answer(429, null, { 'Retry-After': '7' })
    const page = await onThePage()
    cleanup()
    document.body.innerHTML = ''
    localStorage.clear()
    const window_ = await inTheWindow()

    expect(page.text).toContain('Try again in 7 seconds.')
    expect(window_.text).toBe(page.text)
  })
})
