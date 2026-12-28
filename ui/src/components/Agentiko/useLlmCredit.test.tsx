// @vitest-environment jsdom
/**
 * When the rail reads the tenant's credit: on open, on demand (a failed turn calls `refresh`), and once at the instant a
 * monthly limit resumes; never on a schedule of its own, and a failed read keeps what was known.
 */
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { type WidgetTransport, WidgetTransportProvider } from '../../transport/widgetTransport'
import { resetClockForTests } from '../../utils/clock'

import { useLlmCredit } from './useLlmCredit'

const ENDPOINT = '/call?resource=restactions&name=tenant-trial&namespace=krateo-system'
const body = (credit?: Record<string, unknown>) => new Response(JSON.stringify({ status: credit ? { credit } : { trial: null } }))
const TRIAL = { reason: 'trial_exhausted', state: 'suspended' }

const harness = (answers: (() => Promise<Response>)[]) => {
  const fetchImpl = vi.fn(() => (answers.shift() ?? (() => Promise.resolve(body())))())
  const transport = { fetch: fetchImpl, identity: 'signed-in', live: true, onUnauthorized: () => undefined, writes: true } as unknown as WidgetTransport
  const wrapper = ({ children }: { children: ReactNode }) => <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
  return { fetchImpl, wrapper }
}

const settle = () => new Promise((done) => { setTimeout(done, 10) })

const args = { enabled: true, endpoint: ENDPOINT, open: true, snowplowBaseUrl: 'https://snowplow.test' }

beforeEach(() => { vi.spyOn(console, 'error').mockImplementation(() => undefined) })
afterEach(() => {
  cleanup()
  resetClockForTests()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('useLlmCredit', () => {
  it('reads when the rail opens and says so in its phase', async () => {
    const { fetchImpl, wrapper } = harness([() => Promise.resolve(body(TRIAL))])
    const { result } = renderHook(() => useLlmCredit(args), { wrapper })
    await waitFor(() => expect(result.current.phase).toBe('trial'))
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('reads nothing while the rail is closed, and again when it opens', async () => {
    const { fetchImpl, wrapper } = harness([() => Promise.resolve(body(TRIAL))])
    const { rerender, result } = renderHook((props: typeof args) => useLlmCredit(props), { initialProps: { ...args, open: false }, wrapper })
    expect(fetchImpl).not.toHaveBeenCalled()
    rerender({ ...args, open: true })
    await waitFor(() => expect(result.current.phase).toBe('trial'))
  })

  it('reads nothing with no endpoint configured, or when not licensed', () => {
    const { fetchImpl, wrapper } = harness([])
    renderHook(() => useLlmCredit({ ...args, endpoint: undefined }), { wrapper })
    renderHook(() => useLlmCredit({ ...args, enabled: false }), { wrapper })
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('reads again on refresh (a failed turn) and the notice goes when the credit is back', async () => {
    const { fetchImpl, wrapper } = harness([() => Promise.resolve(body(TRIAL)), () => Promise.resolve(body())])
    const { result } = renderHook(() => useLlmCredit(args), { wrapper })
    await waitFor(() => expect(result.current.phase).toBe('trial'))
    act(() => { result.current.refresh() })
    await waitFor(() => expect(result.current.phase).toBe('none'))
    expect(fetchImpl).toHaveBeenCalledTimes(2)
  })

  it('a refresh finds a suspension that began after the rail opened', async () => {
    const { wrapper } = harness([() => Promise.resolve(body()), () => Promise.resolve(body({ reason: 'monthly_limit', state: 'suspended', suspendedUntil: '2099-01-05T00:00:00Z' }))])
    const { result } = renderHook(() => useLlmCredit(args), { wrapper })
    await waitFor(() => expect(result.current.phase).toBe('none'))
    act(() => { result.current.refresh() })
    await waitFor(() => expect(result.current.phase).toBe('monthly'))
  })

  it('an answer "not found" (the RESTAction is not in that namespace) leaves the rail usable and says nothing', async () => {
    const { fetchImpl, wrapper } = harness([() => Promise.resolve(new Response('not found', { status: 404 }))])
    const { result } = renderHook(() => useLlmCredit(args), { wrapper })
    await waitFor(() => expect(fetchImpl).toHaveBeenCalledTimes(1))
    await settle()
    expect(result.current.phase).toBe('none')
    expect(result.current.credit).toEqual({ kind: 'active' })
  })

  it('keeps what it knew when a read fails, and when it answers a flat body', async () => {
    const { wrapper } = harness([
      () => Promise.resolve(body(TRIAL)),
      () => Promise.resolve(new Response('no', { status: 500 })),
      () => Promise.resolve(new Response(JSON.stringify({ trial: null }))),
    ])
    const { result } = renderHook(() => useLlmCredit(args), { wrapper })
    await waitFor(() => expect(result.current.phase).toBe('trial'))
    await act(async () => {
      result.current.refresh()
      await settle()
    })
    expect(result.current.phase).toBe('trial')
    await act(async () => {
      result.current.refresh()
      await settle()
    })
    expect(result.current.phase).toBe('trial')
  })

  it('an older answer never overwrites a newer one', async () => {
    let slow: (response: Response) => void = () => undefined
    const { wrapper } = harness([() => new Promise<Response>((resolve) => { slow = resolve }), () => Promise.resolve(body())])
    const { result } = renderHook(() => useLlmCredit(args), { wrapper })
    act(() => { result.current.refresh() })
    await waitFor(() => expect(result.current.phase).toBe('none'))
    await act(async () => {
      slow(body(TRIAL))
      await settle()
    })
    expect(result.current.phase).toBe('none')
  })

  it('at the resume instant it renders again as resumed and reads once; before it, nothing', async () => {
    vi.useFakeTimers({ now: Date.parse('2027-01-04T23:59:00Z'), shouldAdvanceTime: false })
    const until = '2027-01-05T00:00:00Z'
    const { fetchImpl, wrapper } = harness([
      () => Promise.resolve(body({ reason: 'monthly_limit', state: 'suspended', suspendedUntil: until })),
      () => Promise.resolve(body({ reason: 'monthly_limit', state: 'suspended', suspendedUntil: until })),
    ])
    const { result } = renderHook(() => useLlmCredit(args), { wrapper })
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(result.current.phase).toBe('monthly')
    await act(async () => { await vi.advanceTimersByTimeAsync(30_000) })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
    await act(async () => { await vi.advanceTimersByTimeAsync(31_000) })
    expect(fetchImpl).toHaveBeenCalledTimes(2)
    expect(result.current.phase).toBe('resumed')
  })

  it('a trial or an active credit schedules no instant at all', async () => {
    vi.useFakeTimers()
    const { fetchImpl, wrapper } = harness([() => Promise.resolve(body(TRIAL))])
    renderHook(() => useLlmCredit(args), { wrapper })
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    await act(async () => { await vi.advanceTimersByTimeAsync(24 * 3_600_000) })
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })
})
