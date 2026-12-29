/**
 * The click on Sign out ends the session from THIS tab, so the stream the page holds open is closed by the tab itself, ahead of the call
 * that ends the session. It is not opened again (not by a late arm, not by the backoff), and the 401 that the end itself would draw
 * raises no "session expired" dialog. Without the gate the stream stays open until authn answers it 401 SessionEnded, and the person is
 * shown a dialog for a sign-out they just asked for.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { __resetSessionEnding, beginSessionEnding } from '../utils/sessionEnding'
import { raiseSessionExpired } from '../utils/sessionResume'

import { RefreshManager, __resetRefreshEntries, isReadRepeated, markReadUnanswered, recordRefreshHeaders, refreshManager, type RefreshCoords } from './refreshSse'

vi.mock('../utils/sessionResume', () => ({ raiseSessionExpired: vi.fn(() => Promise.resolve('resumed')) }))

const CRED = { getAccessToken: () => 'test-token', resume: () => raiseSessionExpired() }
type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

afterEach(() => {
  __resetRefreshEntries()
  __resetSessionEnding()
  refreshManager.reset()
  vi.unstubAllGlobals()
  vi.useRealTimers()
  vi.mocked(raiseSessionExpired).mockClear()
})

const openStream = (): Response => ({ body: new ReadableStream<Uint8Array>({ start() { /* held open */ } }), ok: true, status: 200 }) as unknown as Response
const refused = (): Response => ({ body: null, ok: false, status: 401 }) as unknown as Response
const coords = (name: string): RefreshCoords => ({ class: 'widgets', group: 'g', name, namespace: 'ns', resource: 'r', version: 'v1' })

describe('refresh stream and Sign out', () => {
  it('closes the open stream at the click, and opens none after it', async () => {
    vi.useFakeTimers()
    const signals: AbortSignal[] = []
    const fetchMock = vi.fn<FetchFn>((_url, init) => {
      if (init?.signal) { signals.push(init.signal) }

      return Promise.resolve(openStream())
    })
    vi.stubGlobal('fetch', fetchMock)
    refreshManager.configure('https://portal.example/content', CRED)
    refreshManager.arm('w1', coords('n1'), 'k1', vi.fn())
    await vi.advanceTimersByTimeAsync(500)
    expect(signals).toHaveLength(1)
    expect(signals[0].aborted).toBe(false)

    beginSessionEnding()
    expect(signals[0].aborted).toBe(true)

    // A widget that arms afterwards, and every timer that would reconnect, open nothing.
    refreshManager.arm('w2', coords('n2'), 'k2', vi.fn())
    await vi.advanceTimersByTimeAsync(120_000)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a 401 answered while the end is under way raises no session-expired dialog and retries nothing', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn<FetchFn>(() => {
      beginSessionEnding()

      return Promise.resolve(refused())
    })
    vi.stubGlobal('fetch', fetchMock)
    const mgr = new RefreshManager()
    mgr.configure('https://portal.example/content', CRED)
    mgr.arm('w1', coords('n1'), 'k1', vi.fn())
    await vi.advanceTimersByTimeAsync(500)
    await vi.advanceTimersByTimeAsync(120_000)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(raiseSessionExpired).not.toHaveBeenCalled()
    mgr.reset()
  })

  it('control: the same 401 with no sign-out under way raises the dialog', async () => {
    vi.useFakeTimers()
    // The dialog's answer is 'logout' here: a 'resumed' one reconnects, and the second 401 would be a second call that this control does not count.
    vi.mocked(raiseSessionExpired).mockResolvedValueOnce('logout')
    vi.stubGlobal('fetch', vi.fn<FetchFn>(() => Promise.resolve(refused())))
    const mgr = new RefreshManager()
    mgr.configure('https://portal.example/content', CRED)
    mgr.arm('w1', coords('n1'), 'k1', vi.fn())
    await vi.advanceTimersByTimeAsync(500)

    expect(raiseSessionExpired).toHaveBeenCalledTimes(1)
    mgr.reset()
  })
})

describe('the timers of the parts', () => {
  const NAMES = { 'X-Snowplow-Refreshes-Accepts': 'key' }
  const read = (name: string, key: string) => {
    recordRefreshHeaders(name, new URLSearchParams({ apiVersion: 'g/v1', name, namespace: 'ns', resource: 'r' }), new Headers({ ...NAMES, 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Digest': `v1.${name}`, 'X-Snowplow-Refresh-Key': key }))
  }
  const opened = async () => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn<FetchFn>(() => Promise.resolve(new Response(new ReadableStream<Uint8Array>({ start() { /* held open */ } }), { headers: NAMES, status: 200 }))))
    read('w1', 'k1')
    refreshManager.configure('https://portal.example/content', CRED)
    const refetch = vi.fn()
    const disarm = refreshManager.arm('w1', coords('w1'), 'k1', refetch)
    await vi.advanceTimersByTimeAsync(500)
    expect(vi.getTimerCount()).toBe(0)
    return { disarm, refetch }
  }
  const failed = () => {
    markReadUnanswered('w1')
    refreshManager.readEnded('w1')
    expect(isReadRepeated('w1')).toBe(true)
    expect(vi.getTimerCount()).toBe(1)
  }

  it('a part that is read on: no read and no timer after the click', async () => {
    const { refetch } = await opened()
    failed()
    beginSessionEnding()
    expect(vi.getTimerCount()).toBe(0)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(refetch).not.toHaveBeenCalled()
  })

  it('a part whose key is still to be compared: no timer after the click', async () => {
    await opened()
    refreshManager.dispatchRefresh('k1', 'another')
    await vi.advanceTimersByTimeAsync(0)
    expect(vi.getTimerCount()).toBe(1)
    beginSessionEnding()
    expect(vi.getTimerCount()).toBe(0)
  })

  it('a part that leaves the page while it is read on: the series ends, and a new one starts from the front', async () => {
    const { disarm, refetch } = await opened()
    failed()
    disarm()
    await vi.advanceTimersByTimeAsync(0)
    expect(isReadRepeated('w1')).toBe(false)
    await vi.advanceTimersByTimeAsync(120_000)
    expect(refetch).not.toHaveBeenCalled()
    expect(vi.getTimerCount()).toBe(0)
  })
})
