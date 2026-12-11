// @vitest-environment jsdom
/**
 * The oidc/oauth callback when a cluster policy refuses the credential (authn#195, 403 CredentialRefused).
 * Nothing was typed and starting over meets the same policy, so the page offers no way back that reads as a
 * retry: no "start again" and no "return to login" link. It is not a dead end either: one neutral Sign out,
 * which ends the identity provider's session (a bare return to login would sign the same person straight back in).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { IDP_LOGOUT_KEY } from '../../utils/idpLogout'

import Auth from './Auth'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const signOut = vi.hoisted(() => vi.fn(() => Promise.resolve()))
vi.mock('../../utils/logout', () => ({ signOut }))

const catchError = vi.fn()
vi.mock('../../hooks/useCatchError', () => ({ default: () => ({ catchError }) }))

const OIDC = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', clientID: 'x', endSessionURL: 'https://idp.test/logout', redirectURL: 'http://localhost/auth' },
  kind: 'oidc',
  name: 'github',
  path: '/oidc/github',
}

const refusal = (cause: Record<string, unknown>) => JSON.stringify({
  code: 403,
  details: { causes: [{ message: 'denied by admission webhook: [krateo:trial-expired]', reason: 'CredentialRefused', ...cause }] },
  kind: 'Status',
  reason: 'Forbidden',
})

const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

const renderRefused = (cause: Record<string, unknown>, strategies: unknown[] = [OIDC]) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (toUrl(input).endsWith('/strategies')
    ? Promise.resolve(new Response(JSON.stringify(strategies), { status: 200 }))
    : Promise.resolve(new Response(refusal(cause), { status: 403 })))))
  render(
    <MemoryRouter initialEntries={['/auth?code=the-code&state=the-state&kind=oidc']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Auth />
      </QueryClientProvider>
    </MemoryRouter>,
  )
}

beforeEach(() => {
  catchError.mockClear()
  signOut.mockClear()
  localStorage.clear()
  localStorage.setItem('KrateoSL', 'the-state')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Auth callback: a cluster policy refused the credential', () => {
  it('Sign out ends the provider of the strategy that was REFUSED, not another of the same kind', async () => {
    // Two oidc strategies; jsdom serves http:, so only the http redirectURL is the one the exchange picks.
    const other = { ...OIDC, extensions: { ...OIDC.extensions, clientID: 'other', endSessionURL: 'https://other.test/logout', redirectURL: 'https://portal.test/auth' }, name: 'other' }
    renderRefused({ policyCode: 'trial-expired' }, [other, OIDC])

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(JSON.parse(localStorage.getItem(IDP_LOGOUT_KEY) ?? 'null')).toEqual({ clientID: 'x', endSessionURL: 'https://idp.test/logout' })
  })

  it('Sign out calls the shared signOut, having named the provider it must end', async () => {
    renderRefused({ policyCode: 'trial-expired' })

    fireEvent.click(await screen.findByRole('button', { name: 'Sign out' }))

    expect(signOut).toHaveBeenCalledTimes(1)
    expect(signOut).toHaveBeenCalledWith('/login')
    // The refused sign-in stored nothing, so the button had to: signOut leaves through this address.
    expect(JSON.parse(localStorage.getItem(IDP_LOGOUT_KEY) ?? 'null')).toEqual({ clientID: 'x', endSessionURL: 'https://idp.test/logout' })
  })

  it('trial-expired: our text under its own title, and no way back that reads as a retry', async () => {
    renderRefused({ policyCode: 'trial-expired' })

    await waitFor(() => expect(screen.getByText('Your trial has expired.')).toBeTruthy())
    expect(screen.getByText('Sign-in refused')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getAllByRole('button').map((button) => button.textContent)).toEqual(['Sign out'])
    expect(document.body.textContent).not.toMatch(/try again|retry|start the sign-in again|trial-expired|krateo:|admission webhook/i)
  })

  it('an unknown code gets the generic text, and the toast carries the same title and text', async () => {
    renderRefused({ policyCode: 'quota-exceeded' })

    await waitFor(() => expect(screen.getByText('Sign-in was refused by a cluster policy. Ask an administrator.')).toBeTruthy())
    expect(document.body.textContent).not.toMatch(/quota-exceeded/)
    expect(catchError).toHaveBeenCalledTimes(1)
    const [options] = catchError.mock.calls[0] as [{ description: string; message: string }]
    expect(options.message).toBe('Sign-in refused')
    expect(options.description).not.toMatch(/quota-exceeded|admission webhook/)
  })
})
