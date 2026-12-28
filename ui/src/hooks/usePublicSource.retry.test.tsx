// @vitest-environment jsdom

/**
 * A service that was away for a moment must not leave a public form locked for good. While the read says `down`, it is made again
 * when the window gets the focus, when the connection comes back, or when the person asks (`retry`); no timer. Two widgets on one
 * path share the one new read, and a widget that is gone reads nothing and listens to nothing.
 */
import { act, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../public/anonymousTransport'
import { WidgetTransportProvider } from '../transport/widgetTransport'

import { usePublicSourceRead } from './usePublicSource'

const SOURCE = '/request-access/api/v1/config'

const transportOf = () => createAnonymousTransport({ postAllowlist: ['/request-access/api/v1/'] })

const providerOf = (transport: ReturnType<typeof transportOf>) => ({ children }: { children: ReactNode }) => (
  <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
)

/** A service that answers with the given statuses, one per read, and the last one for every read after. */
const service = (...statuses: number[]) => {
  let reads = 0
  return vi.fn(() => {
    const status = statuses[Math.min(reads, statuses.length - 1)]
    reads += 1
    return Promise.resolve(new Response(status === 200 ? '{"ttl":1}' : '{}', { status }))
  })
}

afterEach(() => { vi.unstubAllGlobals() })

const down = async (result: { current: ReturnType<typeof usePublicSourceRead> }) => {
  await waitFor(() => { expect(result.current?.verdict).toBe('down') })
}

describe('a read that failed is made again', () => {
  it.each([
    ['the window gets the focus', () => { window.dispatchEvent(new Event('focus')) }],
    ['the connection comes back', () => { window.dispatchEvent(new Event('online')) }],
  ])('when %s', async (_name, event) => {
    const fetchMock = service(503, 200)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePublicSourceRead(SOURCE), { wrapper: providerOf(transportOf()) })
    await down(result)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    act(event)
    await waitFor(() => { expect(result.current?.verdict).toBe('ok') })
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(result.current?.data).toEqual({ ttl: 1 })
  })

  it('when the person asks (retry)', async () => {
    const fetchMock = service(500, 200)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePublicSourceRead(SOURCE), { wrapper: providerOf(transportOf()) })
    await down(result)
    act(() => { result.current?.retry() })
    await waitFor(() => { expect(result.current?.verdict).toBe('ok') })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('still down after the new read: the verdict stays, and it can be asked again', async () => {
    const fetchMock = service(503, 503, 200)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePublicSourceRead(SOURCE), { wrapper: providerOf(transportOf()) })
    await down(result)
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    await down(result)
    act(() => { window.dispatchEvent(new Event('online')) })
    await waitFor(() => { expect(result.current?.verdict).toBe('ok') })
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('an answered read is not read again by focus or by the connection', async () => {
    const fetchMock = service(200)
    vi.stubGlobal('fetch', fetchMock)
    const { result } = renderHook(() => usePublicSourceRead(SOURCE), { wrapper: providerOf(transportOf()) })
    await waitFor(() => { expect(result.current?.verdict).toBe('ok') })
    act(() => {
      window.dispatchEvent(new Event('focus'))
      window.dispatchEvent(new Event('online'))
    })
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('a widget that is gone before the focus reads nothing more', async () => {
    const fetchMock = service(503, 200)
    vi.stubGlobal('fetch', fetchMock)
    const { result, unmount } = renderHook(() => usePublicSourceRead(SOURCE), { wrapper: providerOf(transportOf()) })
    await down(result)
    unmount()
    act(() => { window.dispatchEvent(new Event('focus')) })
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('two widgets on the same path share the one new read', async () => {
    const fetchMock = service(503, 200)
    vi.stubGlobal('fetch', fetchMock)
    const transport = transportOf()
    const first = renderHook(() => usePublicSourceRead(SOURCE), { wrapper: providerOf(transport) })
    const second = renderHook(() => usePublicSourceRead(SOURCE), { wrapper: providerOf(transport) })
    await down(first.result)
    await down(second.result)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    act(() => { window.dispatchEvent(new Event('focus')) })
    await waitFor(() => { expect(first.result.current?.verdict).toBe('ok') })
    await waitFor(() => { expect(second.result.current?.verdict).toBe('ok') })
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})
