// @vitest-environment jsdom
/**
 * The language at sign-in. The shell's first paint WAITS for the person's read, which starts with the
 * shell's first widget fetch (the children are mounted at once, hidden), and the order is: the person's
 * choice, else the Platform's default, else English. A failed read falls back and is logged. There is no
 * cache of the language in the browser to be wrong about it.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { useEffect } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { WIDGET_READ_DEADLINE_MS } from '../hooks/widgetRequest'
import type { WidgetTransport } from '../transport/widgetTransport'
import { WidgetTransportProvider } from '../transport/widgetTransport'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { SNOWPLOW_API_BASE_URL: 'https://snowplow.test', USER_LOCALE: '/call?resource=restactions&name=user-locale&namespace=krateo-system' } },
  }),
}))

import { BrowserLocale } from './browserLocale'
import { loadCatalog } from './i18n'
import { getLocale, setLocale } from './locale'
import { bootLocale, LocaleBoot, resetLocaleBoot } from './LocaleBoot'

// The browser's language is fetched before the first paint in the app (startup.ts); the tests that start in Italian do the same.
beforeAll(async () => { await loadCatalog('it') })

library.add(fas)

/** What snowplow `/call` really answers for a RESTAction: the object itself, the filter's output under `.status`. */
const envelope = (status: Record<string, unknown>) => ({
  apiVersion: 'templates.krateo.io/v1', kind: 'RESTAction', metadata: { name: 'user-locale', namespace: 'krateo-system' }, status,
})
const flat = (over: Record<string, unknown> = {}) => ({
  available: true, cmName: 'dashboard-x', namespace: 'krateo-user-layouts', orgDefault: '', personal: '', state: 'ready', ...over,
})
const answer = (over: Record<string, unknown> = {}) => envelope(flat(over))

interface Deferred { resolve: (body: unknown, status?: number) => void; reject: (error: Error) => void }

/** A transport whose read stays open until the test answers it: so "before" can be looked at. */
const held = () => {
  const pending: Deferred[] = []
  const fetch = vi.fn(() => new Promise<Response>((resolve, reject) => {
    pending.push({ reject, resolve: (body, status = 200) => { resolve(new Response(JSON.stringify(body), { status })) } })
  }))
  const transport = { fetch, identity: 'signed-in', live: false, onUnauthorized: vi.fn(), writes: true } as unknown as WidgetTransport
  return { fetch, pending, transport }
}

const Child = ({ onMount }: { onMount: () => void }) => {
  useEffect(() => { onMount() }, [onMount])
  return <p data-testid='child'>shell</p>
}

const shown = () => {
  const host = screen.getByTestId('child').parentElement as HTMLElement
  return { hidden: host.style.visibility === 'hidden', inert: host.hasAttribute('inert') }
}

beforeEach(async () => {
  localStorage.setItem('K_user', JSON.stringify({ user: { username: 'test-user' } }))
  resetLocaleBoot()
  await setLocale('en')
})
afterEach(async () => {
  cleanup()
  resetLocaleBoot()
  await setLocale('en')
  vi.restoreAllMocks()
  localStorage.clear()
})

describe('first paint waits for the language read, which runs alongside the shell', () => {
  it('mounts the shell at once, hidden and inert, and shows it only once the language is set', async () => {
    const { fetch, pending, transport } = held()
    const mounted = vi.fn()
    render(<WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={mounted} /></LocaleBoot></WidgetTransportProvider>)

    // Before the answer: the shell's own requests are already in flight (it is mounted), the read is out, nothing is shown.
    await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(1) })
    expect(mounted).toHaveBeenCalled()
    expect(shown()).toEqual({ hidden: true, inert: true })
    // Not a blank page: the app's own boot indicator (startPages/StartLoading) is up for the whole wait.
    const waiting = screen.getByTestId('locale-boot-loading')
    expect(waiting.textContent).toBe('Loading the portal…')
    expect(waiting.closest('[inert]')).toBeNull()
    expect(getLocale()).toBe('en')

    await act(() => {
      pending[0].resolve(answer({ personal: 'it' }))
      return Promise.resolve()
    })
    await waitFor(() => { expect(shown()).toEqual({ hidden: false, inert: false }) })
    // At the moment it is shown the language is already the person's: no flash of another one.
    expect(getLocale()).toBe('it')
    expect(document.documentElement.lang).toBe('it')
    expect(screen.queryByTestId('locale-boot-loading')).toBeNull()
  })

  it('asks as the person: their username is the lookup key', async () => {
    const { fetch, pending, transport } = held()
    render(<WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={vi.fn()} /></LocaleBoot></WidgetTransportProvider>)
    await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(1) })
    const [url, init] = fetch.mock.calls[0] as unknown as [string, RequestInit]
    expect(url).not.toContain('test-user')
    expect(JSON.parse(init.body as string)).toEqual({ extras: { username: 'test-user' } })
    await act(() => {
      pending[0].resolve(answer())
      return Promise.resolve()
    })
  })

  it('the shell, then /auth in an Italian browser, then the shell again: the account\'s language is back, with no second read', async () => {
    vi.spyOn(navigator, 'languages', 'get').mockReturnValue(['it-IT'])
    const { fetch, pending, transport } = held()
    const shell = () => <WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={vi.fn()} /></LocaleBoot></WidgetTransportProvider>
    const first = render(shell())
    await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(1) })
    await act(() => {
      pending[0].resolve(answer({ personal: 'en' }))
      return Promise.resolve()
    })
    await waitFor(() => { expect(shown().hidden).toBe(false) })
    expect(getLocale()).toBe('en')
    first.unmount()

    // The step-up trip: /auth is outside the shell and follows the browser.
    const auth = render(<BrowserLocale><p>auth</p></BrowserLocale>)
    expect(getLocale()).toBe('it')
    auth.unmount()

    // Back in the shell: shown at once, language already the account's, nothing read again.
    render(shell())
    await waitFor(() => { expect(getLocale()).toBe('en') })
    expect(shown().hidden).toBe(false)
    expect(fetch).toHaveBeenCalledTimes(1)
  })

  it('a remount for the same person shows at once and does not read again', async () => {
    const { fetch, pending, transport } = held()
    const first = render(<WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={vi.fn()} /></LocaleBoot></WidgetTransportProvider>)
    await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(1) })
    await act(() => {
      pending[0].resolve(answer({ personal: 'it' }))
      return Promise.resolve()
    })
    await waitFor(() => { expect(shown().hidden).toBe(false) })
    first.unmount()
    render(<WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={vi.fn()} /></LocaleBoot></WidgetTransportProvider>)
    expect(shown()).toEqual({ hidden: false, inert: false })
    expect(fetch).toHaveBeenCalledTimes(1)
  })
})

describe('a hung read', () => {
  afterEach(() => { vi.useRealTimers() })

  it('settles at the widget path\'s deadline even when the transport ignores the abort signal, then shows the shell in English and logs', async () => {
    vi.useFakeTimers()
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    // Never answers and never looks at `signal`: the case that hangs.
    const fetchImpl = vi.fn(() => new Promise<Response>(() => undefined))
    const transport = { fetch: fetchImpl, identity: 'signed-in', live: false, onUnauthorized: vi.fn(), writes: true } as unknown as WidgetTransport
    render(<WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={vi.fn()} /></LocaleBoot></WidgetTransportProvider>)
    await act(async () => { await vi.advanceTimersByTimeAsync(WIDGET_READ_DEADLINE_MS - 1) })
    expect(shown()).toEqual({ hidden: true, inert: true })
    expect(screen.getByTestId('locale-boot-loading')).toBeTruthy()

    await act(async () => { await vi.advanceTimersByTimeAsync(2) })
    expect(shown()).toEqual({ hidden: false, inert: false })
    expect(screen.queryByTestId('locale-boot-loading')).toBeNull()
    expect(getLocale()).toBe('en')
    expect(log).toHaveBeenCalled()
  })
})

describe('the order of the language', () => {
  const boot = async (body: unknown, status = 200) => {
    const fetchImpl = vi.fn(() => Promise.resolve(new Response(JSON.stringify(body), { status })))
    await bootLocale({ endpoint: '/call?x=1', fetchImpl, snowplowBaseUrl: 'https://snowplow.test', username: 'test-user' })
  }

  it('the person\'s own choice wins over the Platform default', async () => {
    await boot(answer({ orgDefault: 'en', personal: 'it' }))
    expect(getLocale()).toBe('it')
  })
  it('with no choice of their own the Platform default applies', async () => {
    await boot(answer({ orgDefault: 'it' }))
    expect(getLocale()).toBe('it')
  })
  it('with neither, English', async () => {
    await boot(answer())
    expect(getLocale()).toBe('en')
  })
  it('where there is no per-person store (disabled) the person gets the Platform default', async () => {
    await boot(answer({ available: false, orgDefault: 'it', state: 'disabled' }))
    expect(getLocale()).toBe('it')
  })
  it('a failed read is logged, and the Platform default does not exist to be had, so English', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await boot({ message: 'down' }, 503)
    expect(getLocale()).toBe('en')
    expect(log).toHaveBeenCalled()
  })
  it('a read that answers an unreadable person still gives the Platform default, and the shell is shown', async () => {
    await boot(answer({ available: false, orgDefault: 'it', state: 'unreadable' }))
    expect(getLocale()).toBe('it')
  })
  it('a read that throws is logged and the shell is shown in English, never held', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const fetchImpl = vi.fn(() => Promise.reject(new Error('network')))
    await bootLocale({ endpoint: '/call?x=1', fetchImpl, snowplowBaseUrl: 'https://snowplow.test', username: 'test-user' })
    expect(getLocale()).toBe('en')
    expect(log).toHaveBeenCalled()
  })
  it('with nobody signed in nothing is asked, and the shell is not held', async () => {
    localStorage.clear()
    const { fetch, transport } = held()
    render(<WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={vi.fn()} /></LocaleBoot></WidgetTransportProvider>)
    await waitFor(() => { expect(shown().hidden).toBe(false) })
    expect(fetch).not.toHaveBeenCalled()
  })

  it('a sign-in without an account name still gets the Platform default: the read is made, with no name in it', async () => {
    localStorage.setItem('K_user', JSON.stringify({ user: { displayName: 'Somebody' } }))
    const { fetch, transport } = held()
    render(<WidgetTransportProvider value={transport}><LocaleBoot><Child onMount={vi.fn()} /></LocaleBoot></WidgetTransportProvider>)
    await waitFor(() => { expect(fetch).toHaveBeenCalledTimes(1) })
    expect(JSON.stringify(fetch.mock.calls[0])).not.toContain('username')
  })

  it('an install with no USER_LOCALE reads nothing and is English', async () => {
    const fetchImpl = vi.fn()
    await bootLocale({ endpoint: undefined, fetchImpl, snowplowBaseUrl: 'https://snowplow.test', username: 'test-user' })
    expect(fetchImpl).not.toHaveBeenCalled()
    expect(getLocale()).toBe('en')
  })
  it('nothing about the language is cached in the browser', async () => {
    const before = JSON.stringify({ ...localStorage })
    await boot(answer({ personal: 'it' }))
    expect(JSON.stringify({ ...localStorage })).toBe(before)
  })
})
