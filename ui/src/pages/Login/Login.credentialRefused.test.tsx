// @vitest-environment jsdom
/**
 * The password form when a cluster policy refuses the credential (authn#195, 403 CredentialRefused).
 * The password was right, so the page must not say it was wrong, must not empty the field, must not
 * suggest a retry, and must show our text for the policy's code, never authn's message or the code.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Login from './Login'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const refusal = (cause: Record<string, unknown>) => JSON.stringify({
  code: 403,
  details: { causes: [{ message: 'denied by admission webhook: [krateo:trial-expired]', reason: 'CredentialRefused', ...cause }] },
  kind: 'Status',
  reason: 'Forbidden',
})

const STRATEGIES: Record<string, { kind: string; name: string; path: string }> = {
  basic: { kind: 'basic', name: 'basic', path: '/basic/login' },
  ldap: { kind: 'ldap', name: 'corp', path: '/ldap/login' },
}

const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

const refuseWith = async (strategy: 'basic' | 'ldap', cause: Record<string, unknown>) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (toUrl(input).endsWith('/strategies')
    ? Promise.resolve(new Response(JSON.stringify([STRATEGIES[strategy]]), { status: 200 }))
    : Promise.resolve(new Response(refusal(cause), { status: 403 })))))
  render(
    <App>
      <MemoryRouter initialEntries={['/login']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
  fireEvent.change(await screen.findByLabelText('Username'), { target: { value: 'ada' } })
  fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'right-password' } })
  fireEvent.click(screen.getByRole('button', { name: strategy === 'ldap' ? /ldap sign in/i : /^sign in$/i }))
  return (await screen.findByRole('alert')).textContent ?? ''
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  document.body.innerHTML = ''
  localStorage.clear()
})

describe('Login: a cluster policy refused the credential', () => {
  it.each(['basic', 'ldap'] as const)('%s: trial-expired is a plain statement, with no retry in it', async (strategy) => {
    const text = await refuseWith(strategy, { policyCode: 'trial-expired' })

    expect(text).toContain('Sign-in refused')
    expect(text).toContain('Your trial has expired.')
    expect(text).not.toMatch(/wrong username|try again|retry|check (them|both)/i)
    expect(text).not.toMatch(/trial-expired|krateo:|admission webhook/)
    // The password was right: it stays where it was typed.
    expect(screen.getByLabelText<HTMLInputElement>('Password').value).toBe('right-password')
    expect(document.querySelector('.ant-notification-notice')).toBeNull()
  })

  it('an unknown code gets the generic text and does not show the code', async () => {
    const text = await refuseWith('basic', { policyCode: 'quota-exceeded' })
    expect(text).toContain('Sign-in was refused by a cluster policy. Ask an administrator.')
    expect(text).not.toMatch(/quota-exceeded/)
  })

  it('no code gets the generic text', async () => {
    expect(await refuseWith('ldap', {})).toContain('Sign-in was refused by a cluster policy. Ask an administrator.')
  })
})
