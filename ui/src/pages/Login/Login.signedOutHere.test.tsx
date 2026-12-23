// @vitest-environment jsdom
/**
 * The sign-in page right after a sign-out that authn could not confirm: it says, once, that this device is signed out and the others may
 * not be. Never for the next person on the same computer (their sign-in page, a new tab, a reload), and no username is filled in.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { markSignedOutHere } from '../../utils/signedOutMark'

import Login from './Login'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn.test' } }, isLoading: false }),
}))

const page = () => (
  <App>
    <MemoryRouter initialEntries={['/login']}>
      <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
        <Login />
      </QueryClientProvider>
    </MemoryRouter>
  </App>
)

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => {
  localStorage.clear()
  sessionStorage.clear()
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', name: 'basic', path: '/basic/login' }]), { status: 200 }))))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('Login after a sign-out that authn could not confirm', () => {
  it('says so once, with the sentence for the device and no name', async () => {
    markSignedOutHere()
    render(page())
    expect(await screen.findByText('You’re signed out on this device')).toBeTruthy()
    expect(screen.getByText(/couldn’t confirm that your other devices were signed out too/)).toBeTruthy()
    expect((await screen.findByLabelText('Username') as HTMLInputElement).value).toBe('')
    // Gone from storage as soon as it is on screen: a reload, or the next person on this tab, does not see it again.
    expect(sessionStorage.getItem('KrateoSignedOutHere')).toBeNull()
  })

  it('is not there when the sign-out was confirmed (nothing was written), and not after the page was read once', async () => {
    render(page())
    await screen.findByLabelText('Username')
    expect(screen.queryByText('You’re signed out on this device')).toBeNull()
    cleanup()
    markSignedOutHere()
    render(page())
    await screen.findByText('You’re signed out on this device')
    cleanup()
    render(page())
    await screen.findByLabelText('Username')
    expect(screen.queryByText('You’re signed out on this device')).toBeNull()
  })
})
