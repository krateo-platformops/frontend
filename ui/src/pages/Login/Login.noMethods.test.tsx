// @vitest-environment jsdom
/**
 * The sign-in service answers, but with no sign-in method at all.
 *
 * authn does exactly that while the identity provider is down (it leaves out the provider whose discovery
 * fails and answers an empty list), which is the minute after the provider or authn restarts. The page used to
 * take that as the final answer: "There are no authentication methods" (asking a person who cannot sign in to create one) with nothing to press, so the open page
 * stayed there for good and only a reload brought the provider back. It now says it offers no way in at the moment, claiming neither a missing setup nor a start-up, and offers a
 * Retry, which reads the methods again; no timer, no waiting time guessed.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Login from './Login'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const BASIC = [{ kind: 'basic', name: 'basic', path: '/basic/login' }]
const NONE = /You can’t sign in right now/

const renderLogin = () => {
  render(
    <App>
      <MemoryRouter initialEntries={['/login']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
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

describe('Login: the strategies answer lists no sign-in method', () => {
  it('says there is none and offers Retry', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('[]'))))
    renderLogin()
    expect(await screen.findByText(NONE)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Retry' })).toBeTruthy()
  })

  it('Retry reads again: the same page while the answer is still empty, the form once a method is listed, with no timer in between', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(new Response(fetchMock.mock.calls.length <= 2 ? '[]' : JSON.stringify(BASIC))))
    vi.stubGlobal('fetch', fetchMock)
    renderLogin()
    await screen.findByText(NONE)
    expect(fetchMock).toHaveBeenCalledTimes(1)

    await act(async () => {
      screen.getByRole('button', { name: 'Retry' }).click()
      await Promise.resolve()
    })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(await screen.findByText(NONE)).toBeTruthy()

    await act(async () => {
      screen.getByRole('button', { name: 'Retry' }).click()
      await Promise.resolve()
    })
    expect(fetchMock).toHaveBeenCalledTimes(3)
    expect(await screen.findByLabelText('Username')).toBeTruthy()
    expect(screen.queryByText(NONE)).toBeNull()
  })
})
