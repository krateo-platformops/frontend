// @vitest-environment jsdom
/**
 * The "Request access" link, when it leads to one of this portal's own public pages: shown only if the
 * installation serves public pages, asked the way a public page asks (an anonymous read of its root).
 * Only a clear "not enabled" (401) hides it; no answer keeps it; another address is never requested; the
 * form does not wait, and the line is there, empty, before the answer so the page does not move.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Config } from '../../context/ConfigContext'

import Login from './Login'

const branding = vi.hoisted(() => ({ login: undefined as Config['login'] }))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { AUTHN_API_BASE_URL: 'http://authn.test', SNOWPLOW_API_BASE_URL: 'http://snowplow.test' }, login: branding.login, params: { PUBLIC_NAMESPACE: 'krateo-public' } },
    isLoading: false,
  }),
}))

// The link's words are the catalog's to change ("Request access" became "Request an account"); what is tested is that it is there.
const REQUEST_LINK = /^Request (access|an account)$/

const toUrl = (input: RequestInfo | URL): string => (input instanceof Request ? input.url : String(input))

/** What the public page's root answers: a status, or nothing at all (the network failed). */
const install = (publicAnswer: number | 'unreachable' | 'never') => {
  const fetchMock = vi.fn<typeof fetch>((input: RequestInfo | URL, init?: RequestInit) => {
    const url = toUrl(input)
    if (url.endsWith('/strategies')) { return Promise.resolve(new Response(JSON.stringify([{ kind: 'basic', path: '/basic/login' }]), { status: 200 })) }
    if (publicAnswer === 'unreachable') { return Promise.reject(new TypeError('fetch failed')) }
    // No answer ever, but it ends when the caller gives up, as the real fetch does.
    if (publicAnswer === 'never') {
      return new Promise<Response>((_, reject) => {
        init?.signal?.addEventListener('abort', () => { reject(new DOMException('aborted', 'AbortError')) })
      })
    }
    return Promise.resolve(new Response('{}', { status: publicAnswer }))
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}

const publicReads = (fetchMock: ReturnType<typeof install>) => fetchMock.mock.calls.filter(([input]) => toUrl(input).startsWith('http://snowplow.test'))

const renderLogin = async () => {
  const view = render(
    <App>
      <MemoryRouter initialEntries={['/login']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
          <Login />
        </QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
  await screen.findByLabelText('Username')
  return view
}

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
beforeEach(() => { branding.login = { requestAccountUrl: '/public/request-access' } })
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  document.body.innerHTML = ''
  localStorage.clear()
})

describe('the Request access link to this portal\'s own public page', () => {
  it('is shown when public pages are served, after one anonymous read of that page\'s root', async () => {
    const fetchMock = install(200)
    await renderLogin()
    expect(await screen.findByRole('link', { name: REQUEST_LINK })).toBeTruthy()
    const reads = publicReads(fetchMock)
    expect(reads).toHaveLength(1)
    expect(toUrl(reads[0][0])).toContain('page-request-access')
    expect(toUrl(reads[0][0])).toContain('krateo-public')
    // The read the public pages themselves use: no credential of any kind.
    expect(reads[0][1]).toMatchObject({ credentials: 'omit' })
    expect(JSON.stringify(reads[0][1])).not.toMatch(/authorization/i)
  })

  it('is hidden when the installation says public pages are not enabled (401)', async () => {
    const fetchMock = install(401)
    const { container } = await renderLogin()
    await waitFor(() => { expect(publicReads(fetchMock)).toHaveLength(1) })
    await waitFor(() => { expect(screen.queryByRole('link', { name: REQUEST_LINK })).toBeNull() })
    // CONTROL: the same page with the answer "served" shows it (the first test); and the form is there either way.
    expect(container.querySelector('input[type="password"], input[autocomplete="current-password"]')).toBeTruthy()
  })

  it.each([403, 404, 503])('stays when the read answers %i: that does not say the pages are off', async (status) => {
    const fetchMock = install(status)
    await renderLogin()
    await waitFor(() => { expect(publicReads(fetchMock)).toHaveLength(1) })
    expect(await screen.findByRole('link', { name: REQUEST_LINK })).toBeTruthy()
  })

  it('stays when nothing answers: unreachable, or no answer within the wait', async () => {
    install('unreachable')
    await renderLogin()
    expect(await screen.findByRole('link', { name: REQUEST_LINK })).toBeTruthy()
    cleanup()
    vi.useFakeTimers()
    install('never')
    render(
      <App>
        <MemoryRouter initialEntries={['/login']}>
          <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
            <Login />
          </QueryClientProvider>
        </MemoryRouter>
      </App>,
    )
    expect(screen.queryByRole('link', { name: REQUEST_LINK })).toBeNull()
    await act(async () => { await vi.advanceTimersByTimeAsync(5100) })
    expect(screen.getByRole('link', { name: REQUEST_LINK })).toBeTruthy()
  })

  it('does not move the page: the line is there, empty and one line high, before the answer', async () => {
    install('never')
    const { container } = await renderLogin()
    const line = container.querySelector('main p[class*="requestAccountReserved"]')
    expect(line).toBeTruthy()
    expect(line?.textContent).toBe('')
  })

  it('never requests an address outside the portal, and shows it as configured', async () => {
    branding.login = { requestAccountUrl: 'https://help.example.com/request' }
    const fetchMock = install(200)
    await renderLogin()
    expect(screen.getByRole('link', { name: REQUEST_LINK }).getAttribute('href')).toBe('https://help.example.com/request')
    expect(publicReads(fetchMock)).toHaveLength(0)
  })

  it('with no link configured, offers the portal\'s own page where the installation serves it', async () => {
    branding.login = undefined
    install(200)
    await renderLogin()
    expect((await screen.findByRole('link', { name: REQUEST_LINK })).getAttribute('href')).toBe('/public/request-access')
  })

  it.each([401, 403, 404, 503, 'unreachable' as const])('with no link configured, and the page answering %s: no link and no empty line', async (answer) => {
    branding.login = undefined
    const fetchMock = install(answer)
    const { container } = await renderLogin()
    await waitFor(() => { expect(publicReads(fetchMock)).toHaveLength(1) })
    await act(async () => { await Promise.resolve() })
    expect(screen.queryByRole('link', { name: REQUEST_LINK })).toBeNull()
    expect(container.querySelector('main p[class*="requestAccountReserved"]')).toBeNull()
  })

  it('a configured path outside /public/ is shown and not requested', async () => {
    branding.login = { requestAccountUrl: '/accounts/request' }
    const fetchMock = install(200)
    await renderLogin()
    expect(screen.getByRole('link', { name: REQUEST_LINK })).toBeTruthy()
    expect(publicReads(fetchMock)).toHaveLength(0)
  })
})
