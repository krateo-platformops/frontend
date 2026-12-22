// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetReadKeyGuard } from '../utils/readKeyGuard'

import { useReadKeyGuard } from './useReadKeyGuard'
import { canonicalWidgetEndpoint } from './widgetRequest'

const ENDPOINT = '/call?resource=selects&apiVersion=widgets.templates.krateo.io/v1beta1&name=costs-month&namespace=tenant-acme'
const LOOP = ['', '{"month":"2026-12"}', '', '{"month":"2026-12"}', '', '{"month":"2026-12"}', '', '{"month":"2026-12"}']

const withClient = (client: QueryClient) => ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>

describe('useReadKeyGuard', () => {
  beforeEach(() => { resetReadKeyGuard() })
  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('in a test a loop THROWS: a page under test must not hide it', () => {
    const client = new QueryClient()
    // React reports a render that throws on the console itself; keep the run quiet.
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { rerender } = renderHook(({ key }) => useReadKeyGuard(ENDPOINT, key), { initialProps: { key: LOOP[0] }, wrapper: withClient(client) })
    const loop = () => {
      for (const key of LOOP.slice(1)) { rerender({ key }) }
    }
    expect(loop).toThrow(/kept changing its read key without anybody acting/)
    // and it keeps throwing: a render after the first throw (React renders again at once) must not find the page fine
    expect(() => { rerender({ key: LOOP[1] }) }).toThrow(/kept changing its read key without anybody acting/)
  })

  it('in the app it stops: the last key with content is read, the browser log names widget, page and keys, once', () => {
    vi.stubEnv('MODE', 'production')
    const client = new QueryClient()
    client.setQueryData(['widgets', canonicalWidgetEndpoint(ENDPOINT), '{"month":"2026-12"}'], { kind: 'Select' })
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { rerender, result } = renderHook(({ key }) => useReadKeyGuard(ENDPOINT, key), { initialProps: { key: LOOP[0] }, wrapper: withClient(client) })
    for (const key of LOOP.slice(1)) { rerender({ key }) }
    expect(result.current.stopped).toBe(true)
    expect(result.current.extrasParam).toBe('{"month":"2026-12"}')
    // however it goes on changing, what it reads does not
    rerender({ key: '' })
    expect(result.current.extrasParam).toBe('{"month":"2026-12"}')
    expect(error).toHaveBeenCalledTimes(1)
    expect(String(error.mock.calls[0][0])).toContain(canonicalWidgetEndpoint(ENDPOINT))
    // the log names the parameters, never their values
    expect(String(error.mock.calls[0][0])).toContain('month')
    expect(String(error.mock.calls[0][0])).not.toContain('2026-12')
  })

  it('"Try again" follows the key again', () => {
    vi.stubEnv('MODE', 'production')
    const client = new QueryClient()
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { rerender, result } = renderHook(({ key }) => useReadKeyGuard(ENDPOINT, key), { initialProps: { key: LOOP[0] }, wrapper: withClient(client) })
    for (const key of LOOP.slice(1)) { rerender({ key }) }
    expect(result.current.stopped).toBe(true)
    act(() => { result.current.retry() })
    rerender({ key: 'fresh' })
    expect(result.current.stopped).toBe(false)
    expect(result.current.extrasParam).toBe('fresh')
  })
})
