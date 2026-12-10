// @vitest-environment jsdom
/**
 * The in-place resume form when a cluster policy refuses the credential (authn#195, 403 CredentialRefused).
 * It used to answer every 403 with "Wrong username or password, try again." — false here (the password was
 * right) and a retry invitation. The modal stays up, with our text.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { invalidateAccessTokenCache } from '../../utils/getAccessToken'
import { __resetSessionResume, isSessionResumePending, raiseSessionExpired } from '../../utils/sessionResume'

import SessionResumeModal from './SessionResumeModal'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))
vi.mock('../../utils/logout', () => ({ forceLogout: vi.fn(() => Promise.resolve()) }))

const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

const refuse = (status: number, cause: Record<string, unknown>) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (toUrl(input).endsWith('/strategies')
    ? Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), { status: 200 }))
    : Promise.resolve(new Response(JSON.stringify({ details: { causes: [cause] } }), { status })))))
}

const submit = async () => {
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
  fireEvent.change(password, { target: { value: 'right' } })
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

describe('SessionResumeModal: a cluster policy refused the credential', () => {
  it('says what the policy says, not "wrong username or password", and stays up', async () => {
    refuse(403, { message: 'denied: [krateo:trial-expired]', policyCode: 'trial-expired', reason: 'CredentialRefused' })
    await submit()

    expect(await screen.findByText('Your trial has expired.')).toBeTruthy()
    expect(document.body.textContent).not.toMatch(/wrong username|try again|trial-expired|krateo:/i)
    expect(isSessionResumePending()).toBe(true)
  })

  it('a plain 403 (a wrong password) is still the wrong-credentials message', async () => {
    refuse(403, { reason: 'InvalidCredentials' })
    await submit()
    expect(await screen.findByText('Wrong username or password, try again.')).toBeTruthy()
  })
})
