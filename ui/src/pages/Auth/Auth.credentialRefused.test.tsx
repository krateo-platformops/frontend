// @vitest-environment jsdom
/**
 * The oidc/oauth callback when a cluster policy refuses the credential (authn#195, 403 CredentialRefused).
 * Nothing was typed and starting over meets the same policy, so the page offers no way back that reads as a
 * retry: no "start again" link and no "return to login" link.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import Auth from './Auth'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const catchError = vi.fn()
vi.mock('../../hooks/useCatchError', () => ({ default: () => ({ catchError }) }))

const OIDC = {
  extensions: { authCodeURL: 'https://idp.test/authorize?client_id=x', redirectURL: 'http://localhost/auth' },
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

const renderRefused = (cause: Record<string, unknown>) => {
  vi.stubGlobal('fetch', vi.fn((input: RequestInfo | URL) => (toUrl(input).endsWith('/strategies')
    ? Promise.resolve(new Response(JSON.stringify([OIDC]), { status: 200 }))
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
  localStorage.clear()
  localStorage.setItem('KrateoSL', 'the-state')
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Auth callback: a cluster policy refused the credential', () => {
  it('trial-expired: our text under its own title, and no way back that reads as a retry', async () => {
    renderRefused({ policyCode: 'trial-expired' })

    await waitFor(() => expect(screen.getByText('Your trial has expired.')).toBeTruthy())
    expect(screen.getByText('Sign-in refused')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.queryByRole('button')).toBeNull()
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
