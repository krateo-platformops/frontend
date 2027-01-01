// @vitest-environment jsdom
/**
 * The sign-in service is busy (503 SignInLimitReached or SignerTimeout) on the password form: the form says so, keeps the username and
 * never the password, and its button is "Try again", locked for as long as the service asked. Nothing is sent by itself.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Login from './Login'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const BASIC = { kind: 'basic', name: 'basic', path: '/basic/login' }
const LDAP = { graphics: { backgroundColor: '#123456', displayName: 'Corp directory', icon: 'key', textColor: '#ffffff' }, kind: 'ldap', name: 'corp', path: '/ldap/login' }
const RAW = 'raw text of the service'

const addressOf = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

const serve = (method: unknown, reason: string, retryAfter: string | null) => {
  const fetchMock = vi.fn((input: RequestInfo | URL) => Promise.resolve(addressOf(input).endsWith('/strategies')
    ? new Response(JSON.stringify([method]), { status: 200 })
    : new Response(JSON.stringify({ code: 503, details: { causes: [{ message: RAW, reason }] }, kind: 'Status', message: RAW }), { headers: retryAfter === null ? {} : { 'Retry-After': retryAfter }, status: 503 })))
  vi.stubGlobal('fetch', fetchMock)
  return () => fetchMock.mock.calls.filter(([input]) => !addressOf(input).endsWith('/strategies')).length
}

const signIn = async (button: string) => {
  render(
    <App>
      <MemoryRouter initialEntries={['/login?next=%2Forders']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
  fireEvent.change(await screen.findByLabelText('Username'), { target: { value: 'ada' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } })
  fireEvent.click(screen.getByRole('button', { name: button }))
  await screen.findByRole('alert')
}
const tryAgain = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Try again' })
const valueOf = (label: string) => screen.getByLabelText<HTMLInputElement>(label).value

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => { vi.spyOn(Math, 'random').mockReturnValue(0) })
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
})

describe('a busy sign-in on the password form', () => {
  it('says so, keeps the username, clears the password, and unlocks "Try again" after the wait without sending anything', async () => {
    const sent = serve(BASIC, 'SignInLimitReached', '1')
    await signIn('Sign in')
    expect(screen.getByRole('alert').textContent).toContain('Too many people are signing in right now. Try again in a few seconds.')
    expect(document.body.textContent).not.toContain(RAW)
    await waitFor(() => { expect(valueOf('Password')).toBe('') })
    expect(valueOf('Username')).toBe('ada')

    expect(tryAgain().disabled).toBe(true)
    expect(screen.getByText('You can try again in 1 second.')).toBeTruthy()
    // The reason is the button's own description, for a person who hears the page.
    expect(document.getElementById(tryAgain().getAttribute('aria-describedby') ?? '')?.textContent).toBe('You can try again in 1 second.')
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'pw' } })
    fireEvent.submit(document.querySelector('form')!)
    await waitFor(() => { expect(tryAgain().disabled).toBe(false) }, { timeout: 3000 })
    expect(screen.queryByText(/You can try again in/)).toBeNull()
    // Neither the end of the wait nor a submit during it sent anything.
    expect(sent()).toBe(1)

    fireEvent.click(tryAgain())
    await waitFor(() => { expect(sent()).toBe(2) })
  })

  it.each([['no Retry-After', null], ['one that is no number of seconds', 'soon']])('with %s the button is active at once', async (_name, header) => {
    serve(BASIC, 'SignerTimeout', header)
    await signIn('Sign in')
    expect(screen.getByRole('alert').textContent).toContain('The platform couldn’t finish your sign-in in time.')
    expect(tryAgain().disabled).toBe(false)
    expect(screen.queryByText(/You can try again in/)).toBeNull()
  })

  it('a directory\'s button in its own colours is drawn as locked while it is', async () => {
    serve(LDAP, 'SignInLimitReached', '1')
    await signIn('Corp directory')
    expect(tryAgain().disabled).toBe(true)
    expect(tryAgain().style.backgroundColor).toBe('')
    await waitFor(() => { expect(tryAgain().disabled).toBe(false) }, { timeout: 3000 })
    expect(tryAgain().style.backgroundColor).not.toBe('')
  })
})
