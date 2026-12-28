/**
 * A 503 with `Retry-After` from the live-update streams (snowplow, while it cannot tell whether the sign-in still stands): the client waits at least that
 * long, plus a spread of its own, asks for no new sign-in, and a re-subscribe during the wait waits too. Without a readable
 * number it behaves as before.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { __resetRefreshEntries, RefreshManager, type RefreshCoords } from './refreshSse'
import { createSseClient } from './sseClient'

const resume = vi.fn(() => Promise.resolve('resumed' as const))

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>
const refused = (retryAfter: string | null) => () => Promise.resolve(new Response('busy', { headers: retryAfter === null ? {} : { 'Retry-After': retryAfter }, status: 503 }))
const coords = (name: string): RefreshCoords => ({ class: 'widgets', group: 'g', name, namespace: 'ns', resource: 'r', version: 'v1' })

/* Math.random at 0.5: the own curve is exactly 1 s on the first retry, and the spread is half of its 5 s. */
beforeEach(() => {
  vi.useFakeTimers()
  // The clock the HTTP date is counted from.
  vi.setSystemTime(new Date('2026-10-21T07:28:00Z'))
  vi.spyOn(Math, 'random').mockReturnValue(0.5)
  vi.spyOn(console, 'error').mockImplementation(() => undefined)
})
afterEach(() => {
  __resetRefreshEntries()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  vi.useRealTimers()
  resume.mockClear()
})

const CASES: [string, string | null, number][] = [
  ['5 seconds', '5', 7500],
  ['no header', null, 1000],
  ['a date 8 seconds ahead', 'Wed, 21 Oct 2026 07:28:08 GMT', 10500],
  ['a date already past', 'Wed, 21 Oct 2026 07:27:00 GMT', 1000],
  ['nonsense', 'soon', 1000],
  ['an absurd number, taken as 30', '86400', 32500],
]

describe.each(CASES)('503 with %s', (_name, header, wait) => {
  it('the refresh stream asks again after that wait and not before', async () => {
    const fetchMock = vi.fn<FetchFn>(refused(header))
    vi.stubGlobal('fetch', fetchMock)
    const manager = new RefreshManager()
    manager.configure('https://portal.example', { getAccessToken: () => 'token', resume })
    manager.arm('w', coords('a'), 'key', vi.fn())
    await vi.advanceTimersByTimeAsync(200)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(wait - 1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(resume).not.toHaveBeenCalled()
    manager.reset()
  })

  it('the event stream asks again after that wait and not before', async () => {
    const fetchMock = vi.fn<FetchFn>(refused(header))
    vi.stubGlobal('fetch', fetchMock)
    const client = createSseClient({ getAccessToken: () => 'token', onAccessTokenInvalidated: () => undefined, resume })
    const stop = client.subscribeSse('https://portal.example/events', 'topic', { onMessage: vi.fn() })
    await vi.advanceTimersByTimeAsync(0)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(wait - 1)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(resume).not.toHaveBeenCalled()
    stop()
  })
})

describe('a re-subscribe while the server asked to wait', () => {
  it('waits for the rest of it instead of asking at once', async () => {
    const fetchMock = vi.fn<FetchFn>(refused('5'))
    vi.stubGlobal('fetch', fetchMock)
    const manager = new RefreshManager()
    manager.configure('https://portal.example', { getAccessToken: () => 'token', resume })
    manager.arm('w', coords('a'), 'key', vi.fn())
    await vi.advanceTimersByTimeAsync(200)
    manager.arm('w2', coords('b'), 'key2', vi.fn())
    await vi.advanceTimersByTimeAsync(7000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(500)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    manager.reset()
  })
})
