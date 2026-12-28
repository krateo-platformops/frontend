// @vitest-environment jsdom
/**
 * Making the request from what was typed can fail (`btoa` did, on "€"). The person reads a sentence in the form, can try again,
 * and nothing is sent. The sentence never holds what was typed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Login from './Login'

const built = vi.fn(() => { throw new Error('could not encode SECRET-PASSWORD') })
vi.mock('../../utils/credentialRequest', () => ({ credentialRequestOf: () => built() }))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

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
})

describe('Login: the request cannot be made', () => {
  it('says so in the form, sends nothing, and the button can be pressed again', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', path: '/basic/login' }]), { status: 200 })))
    vi.stubGlobal('fetch', fetchMock)
    render(
      <App>
        <MemoryRouter initialEntries={['/login']}>
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <Login />
          </QueryClientProvider>
        </MemoryRouter>
      </App>,
    )
    const button = await screen.findByRole('button', { name: 'Sign in' })
    const form = button.closest('form')!
    fireEvent.change(form.querySelector('input:not([type=password])')!, { target: { value: 'ada' } })
    fireEvent.change(form.querySelector('input[type=password]')!, { target: { value: 'SECRET-PASSWORD' } })
    fireEvent.click(button)

    const alert = await screen.findByRole('alert')
    expect(alert.textContent).toContain('nothing was sent')
    expect(alert.textContent).not.toContain('SECRET-PASSWORD')
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(button.hasAttribute('disabled')).toBe(false)
    fireEvent.click(button)
    await waitFor(() => { expect(built).toHaveBeenCalledTimes(2) })
  })
})
