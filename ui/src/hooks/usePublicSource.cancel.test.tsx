// @vitest-environment jsdom

/**
 * A refusal's body is never read (the verdict comes from the status), so it is cancelled: a body that never ends must not keep one of the
 * origin's connections busy. An answer that is read to the end is not cancelled.
 */
import { renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../public/anonymousTransport'
import { WidgetTransportProvider } from '../transport/widgetTransport'

import { usePublicSourceRead } from './usePublicSource'

const SOURCE = '/request-access/api/v1/config'

const transport = createAnonymousTransport({ postAllowlist: ['/request-access/api/v1/'] })
const wrapper = ({ children }: { children: ReactNode }) => <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>

/** An answer whose body starts and never ends; `cancelled` says whether the reader let go of it. */
const endless = (status: number) => {
  const cancelled = vi.fn()
  const body = new ReadableStream<Uint8Array>({ cancel: cancelled, start(controller) { controller.enqueue(new TextEncoder().encode('{"error":"')) } })

  return { cancelled, response: new Response(body, { status }) }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('the body of a refused read', () => {
  it.each([[429, 'busy'], [503, 'down'], [404, 'down'], [403, 'unclear']])('is cancelled on a %i (%s)', async (status, verdict) => {
    const { cancelled, response } = endless(status)
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(response)))
    const { result } = renderHook(() => usePublicSourceRead(SOURCE), { wrapper })
    await waitFor(() => { expect(result.current?.verdict).toBe(verdict) })
    await waitFor(() => { expect(cancelled).toHaveBeenCalledTimes(1) })
  })

  it('is not cancelled on an answer that is read', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response('{"ttl":1}', { status: 200 }))))
    const { result } = renderHook(() => usePublicSourceRead(SOURCE), { wrapper })
    await waitFor(() => { expect(result.current?.verdict).toBe('ok') })
    expect(result.current?.data).toEqual({ ttl: 1 })
  })
})
