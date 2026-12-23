// @vitest-environment jsdom

/**
 * A public form says it cannot be sent BEFORE it is filled in: the path is not on the install's allowlist (no request at all), or
 * the form's service CLEARLY does not answer (a 404, a 5xx, no answer). Everything unclear leaves it usable: a busy service (429),
 * any other 4xx, a body that is not JSON, a read still loading, a form that does not ask for it.
 */
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n/i18n'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'

import { usePostReadiness, usePostReadinessState } from './postReadiness'

const POST = '/request-access/api/v1/requests'
const SOURCE = '/request-access/api/v1/config'
const ALLOW = ['/request-access/api/v1/']
const UNREACHABLE = 'The service this form sends to isn’t answering. Try again later, or ask whoever maintains this page.'
const CANNOT = 'This form can’t be sent from this page. Ask whoever maintains it.'

beforeAll(() => { void i18n.changeLanguage('en') })
afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const readiness = (props: Parameters<typeof usePostReadiness>[0], allowlist: string[] = ALLOW) => {
  const transport = createAnonymousTransport({ postAllowlist: allowlist })
  const wrapper = ({ children }: { children: ReactNode }) => (
    <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
  )
  return renderHook(() => usePostReadiness(props), { wrapper })
}

const answer = (status: number, body = '{}') => vi.fn(() => Promise.resolve(new Response(body, { status })))

describe('the path the form posts to', () => {
  it('is admitted by the allowlist: nothing is said, and nothing is requested', () => {
    const fetchMock = answer(200)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = readiness({ needsSource: undefined, paths: [POST], sourcePath: undefined })
    expect(result.current).toBeUndefined()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is not on the allowlist: said at once, with no request', () => {
    const fetchMock = answer(200)
    vi.stubGlobal('fetch', fetchMock)
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { result } = readiness({ needsSource: undefined, paths: [POST], sourcePath: undefined }, ['/somewhere-else/'])
    expect(result.current).toBe(CANNOT)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('an empty allowlist refuses every form', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { result } = readiness({ needsSource: undefined, paths: [POST], sourcePath: undefined }, [])
    expect(result.current).toBe(CANNOT)
  })

  it('a form with no path to post to is never held back', () => {
    const { result } = readiness({ needsSource: undefined, paths: [], sourcePath: undefined }, [])
    expect(result.current).toBeUndefined()
  })
})

describe('the form\'s service must answer', () => {
  const needs = { needsSource: true, paths: [POST], sourcePath: SOURCE }

  it.each([[404], [500], [502], [503]])('a %i greys the form, with the reason', async (status) => {
    vi.stubGlobal('fetch', answer(status))
    const { result } = readiness(needs)
    await waitFor(() => { expect(result.current).toBe(UNREACHABLE) })
  })

  it('no answer at all (the request fails) greys the form', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    const { result } = readiness(needs)
    await waitFor(() => { expect(result.current).toBe(UNREACHABLE) })
  })

  it('a 200 leaves it usable', async () => {
    const fetchMock = answer(200, '{"confirmationTtlSeconds":86400}')
    vi.stubGlobal('fetch', fetchMock)
    const { result } = readiness(needs)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    expect(result.current).toBeUndefined()
  })

  it.each([[429], [400], [401], [403], [405]])('a %i is not a clear failure: the form stays usable', async (status) => {
    const fetchMock = answer(status)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = readiness(needs)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(result.current).toBeUndefined()
  })

  it('a 200 whose body is not JSON is unclear: the form stays usable', async () => {
    const fetchMock = answer(200, '<html>not json</html>')
    vi.stubGlobal('fetch', fetchMock)
    const { result } = readiness(needs)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) })
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(result.current).toBeUndefined()
  })

  it('while the read is loading the form is usable', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(() => undefined)))
    const { result } = readiness(needs)
    expect(result.current).toBeUndefined()
  })

  it('a source path off the allowlist sends nothing and does not grey the form', async () => {
    const fetchMock = answer(404)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = readiness({ needsSource: true, paths: [POST], sourcePath: '/not-allowed/config' })
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current).toBeUndefined()
  })

  it('a form that does not ask for it is not held back by a failing service, and does not even read it', async () => {
    const fetchMock = answer(500)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = readiness({ needsSource: false, paths: [POST], sourcePath: SOURCE })
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(result.current).toBeUndefined()
  })

  it('asking without a source path does nothing', () => {
    const { result } = readiness({ needsSource: true, paths: [POST], sourcePath: undefined })
    expect(result.current).toBeUndefined()
  })
})

describe('a service that did not answer can be asked again', () => {
  it('gives a way to ask again while the service is down, and the reason', async () => {
    vi.stubGlobal('fetch', answer(503))
    const transport = createAnonymousTransport({ postAllowlist: ALLOW })
    const wrapper = ({ children }: { children: ReactNode }) => <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
    const { result } = renderHook(() => usePostReadinessState({ needsSource: true, paths: [POST], sourcePath: SOURCE }), { wrapper })
    await waitFor(() => { expect(result.current.reason).toBe(UNREACHABLE) })
    expect(typeof result.current.retry).toBe('function')
  })

  it('a path the allowlist refuses cannot be asked again: nothing about it changes by itself', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const transport = createAnonymousTransport({ postAllowlist: [] })
    const wrapper = ({ children }: { children: ReactNode }) => <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
    const { result } = renderHook(() => usePostReadinessState({ needsSource: undefined, paths: [POST], sourcePath: undefined }), { wrapper })
    expect(result.current.reason).toBe(CANNOT)
    expect(result.current.retry).toBeUndefined()
  })
})
