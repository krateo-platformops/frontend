/**
 * A read whose extras travel in the request body still arms live refresh, per identity + extras,
 * and its coordinates (which hold those extras) are only ever sent in the POST subscription body:
 * never in the `GET ?sub=` URL fallback.
 */

import { afterEach, describe, expect, it, vi } from 'vitest'

import { raiseSessionExpired } from '../utils/sessionResume'

import {
  RefreshManager,
  __resetRefreshEntries,
  getRefreshEntry,
  recordRefreshHeaders,
  type RefreshCoords,
} from './refreshSse'

vi.mock('../utils/sessionResume', () => ({ raiseSessionExpired: vi.fn(() => Promise.resolve('resumed')) }))

const CRED = { getAccessToken: () => 'test-token', resume: () => raiseSessionExpired() }

afterEach(() => {
  __resetRefreshEntries()
  vi.unstubAllGlobals()
})

type FetchFn = (url: string, init?: RequestInit) => Promise<Response>

const openStream = (): Response => ({
  body: new ReadableStream<Uint8Array>({ start() { /* held open */ } }),
  ok: true,
  status: 200,
}) as unknown as Response

const headers = (): Headers => {
  const hdrs = new Headers()
  hdrs.set('X-Snowplow-Refresh-Key', 'widgets/ns/probe-result')
  hdrs.set('X-Snowplow-Refresh-Class', 'widgets')
  return hdrs
}

const urlParams = (): URLSearchParams => new URLSearchParams('apiVersion=g/v1&resource=tables&name=t&namespace=ns')

describe('recordRefreshHeaders with extras from the body', () => {
  it('takes the extras into the coordinates, flagged body-only', () => {
    recordRefreshHeaders('w', urlParams(), headers(), '{"probe":"p-1"}')
    const entry = getRefreshEntry('w')
    expect(entry?.coords.extras).toEqual({ probe: 'p-1' })
    expect(entry?.bodyOnly).toBe(true)
  })

  it('a read with its extras in the URL is not body-only', () => {
    const params = urlParams()
    params.set('extras', '{"probe":"p-1"}')
    recordRefreshHeaders('w', params, headers())
    expect(getRefreshEntry('w')?.coords.extras).toEqual({ probe: 'p-1' })
    expect(getRefreshEntry('w')?.bodyOnly).toBeUndefined()
  })

  it('re-records when the extras change under the same key', () => {
    recordRefreshHeaders('w', urlParams(), headers(), '{"probe":"p-1"}')
    const first = getRefreshEntry('w')
    recordRefreshHeaders('w', urlParams(), headers(), '{"probe":"p-2"}')
    expect(getRefreshEntry('w')).not.toBe(first)
    expect(getRefreshEntry('w')?.coords.extras).toEqual({ probe: 'p-2' })
  })
})

describe('subscription transport for a body-extras coordinate', () => {
  const plain: RefreshCoords = { class: 'widgets', group: 'g', name: 'plain', namespace: 'ns', resource: 'r', version: 'v1' }
  const withExtras: RefreshCoords = { ...plain, extras: { probe: 'secret-probe-name' }, name: 'probe' }

  it('sends the extras in the POST body', async () => {
    vi.useFakeTimers()
    const fetchMock = vi.fn<FetchFn>(() => Promise.resolve(openStream()))
    vi.stubGlobal('fetch', fetchMock)
    const mgr = new RefreshManager()
    mgr.configure('https://portal.example/content', CRED)
    mgr.arm('w', withExtras, 'k', vi.fn(), true)
    await vi.advanceTimersByTimeAsync(500)

    const [[url, init]] = fetchMock.mock.calls
    expect(init?.method).toBe('POST')
    expect(url).not.toContain('?sub=')
    expect(JSON.parse(init?.body as string)).toEqual([withExtras])
    mgr.reset()
    vi.useRealTimers()
  })

  it.each([404, 405])('keeps the extras out of the GET ?sub= fallback on %i', async (status) => {
    vi.useFakeTimers()
    const fetchMock = vi.fn<FetchFn>()
      .mockResolvedValueOnce({ body: null, ok: false, status } as unknown as Response)
      .mockImplementation(() => Promise.resolve(openStream()))
    vi.stubGlobal('fetch', fetchMock)
    const mgr = new RefreshManager()
    mgr.configure('https://portal.example/content', CRED)
    mgr.arm('a', plain, 'k-plain', vi.fn())
    mgr.arm('b', withExtras, 'k-extras', vi.fn(), true)
    await vi.advanceTimersByTimeAsync(500)

    const [, [getUrl]] = fetchMock.mock.calls
    expect(getUrl).toContain('/refreshes?sub=')
    const sub = new URL(getUrl).searchParams.get('sub') ?? ''
    const decoded = Buffer.from(sub.replace(/-/g, '+').replace(/_/g, '/'), 'base64').toString('utf8')
    expect(decoded).not.toContain('secret-probe-name')
    expect((JSON.parse(decoded) as RefreshCoords[]).map((coord) => coord.name)).toEqual(['plain'])
    mgr.reset()
    vi.useRealTimers()
  })
})
