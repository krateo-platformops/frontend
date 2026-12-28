// @vitest-environment jsdom
/**
 * The resume window: a request that cannot be made is said and nothing is sent; two people behind one username (300, ldap) is not
 * "try again in a moment".
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as RequestModule from '../../utils/credentialRequest'
import { invalidateAccessTokenCache } from '../../utils/getAccessToken'
import { __resetSessionResume, isSessionResumePending, raiseSessionExpired } from '../../utils/sessionResume'

import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
const fail = vi.hoisted(() => ({ on: false }))
vi.mock('../../utils/credentialRequest', async (original) => {
  const real = await original<typeof RequestModule>()
  return {
    credentialRequestOf: (...args: Parameters<typeof RequestModule.credentialRequestOf>) => {
      if (fail.on) { throw new Error('could not encode right') }
      return real.credentialRequestOf(...args)
    },
  }
})
vi.mock('../../utils/logout', () => ({ forceLogout: vi.fn(() => Promise.resolve()) }))

const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

const refuse = (status: number, cause: Record<string, unknown>) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (toUrl(input).endsWith('/strategies')
    ? Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), { status: 200 }))
    : Promise.resolve(new Response(JSON.stringify({ details: { causes: [cause] } }), { status })))))
}

const submit = async (secret = 'right') => {
  render(
    <MemoryRouter>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <SessionResumeModal />
      </QueryClientProvider>
    </MemoryRouter>,
  )
  act(() => { void raiseSessionExpired() })
  await act(async () => { await Promise.resolve() })
  await waitFor(() => { expect(screen.getByRole('button', { name: 'Sign in' })).toBeTruthy() })
  const [user, password] = Array.from(document.querySelectorAll<HTMLInputElement>('[role="dialog"] input'))
  fireEvent.change(user, { target: { value: 'jordan' } })
  fireEvent.change(password, { target: { value: secret } })
  fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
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
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
})

describe('SessionResumeModal: the request cannot be made', () => {
  it('says so, sends nothing, stays up and can be tried again', async () => {
    fail.on = true
    refuse(403, { reason: 'InvalidCredentials' })
    await submit()

    expect(await screen.findByText(/nothing was sent/)).toBeTruthy()
    expect(vi.mocked(fetch).mock.calls.map(([input]) => toUrl(input))).toEqual(['http://authn.test/strategies'])
    expect(isSessionResumePending()).toBe(true)
    fail.on = false
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }))
    expect(await screen.findByText('Wrong username or password.')).toBeTruthy()
  })
})

describe('SessionResumeModal: two people behind one username', () => {
  it('says so', async () => {
    refuse(300, { reason: 'AmbiguousUser' })
    await submit()
    expect(await screen.findByText(/More than one directory entry matches/)).toBeTruthy()
  })
})

describe('SessionResumeModal: basic sends what was typed as UTF-8', () => {
  it('a password with è and € reaches authn as its UTF-8 bytes', async () => {
    refuse(403, { reason: 'InvalidCredentials' })
    await submit('caffè€')
    await screen.findByText('Wrong username or password.')
    const [, [, init]] = vi.mocked(fetch).mock.calls
    expect((init?.headers as Record<string, string>).Authorization).toBe(`Basic ${Buffer.from('jordan:caffè€', 'utf8').toString('base64')}`)
  })
})
