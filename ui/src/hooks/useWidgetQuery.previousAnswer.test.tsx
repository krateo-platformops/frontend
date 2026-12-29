// @vitest-environment jsdom
/**
 * The previous answer stays while a filter's new read is on the way, and never otherwise (./previousAnswer): not for
 * another route (another object), and not behind an error.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, useNavigate } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WidgetTransportProvider, type WidgetTransport } from '../transport/widgetTransport'

import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true' } } }),
}))

const TABLE = '/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=rows&namespace=ns'
const answer = (title: string, status = 200) => new Response(
  JSON.stringify({ kind: 'Table', metadata: { name: 'rows' }, status: { widgetData: { title } } }),
  { headers: { 'Content-Type': 'application/json' }, status },
)
const transport = { fetch: (url: string, init?: RequestInit) => fetch(url, init), identity: 'signed-in', live: false, onUnauthorized: () => undefined, writes: true } as unknown as WidgetTransport

/** The second read waits until the test lets it go. */
let release: (response: Response) => void = () => undefined
const fetchMock = vi.fn()

beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockImplementationOnce(() => Promise.resolve(answer('day')))
  fetchMock.mockImplementation(() => new Promise<Response>((resolve) => { release = resolve }))
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/things/one?view=day']}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <WidgetTransportProvider value={transport}>{children}</WidgetTransportProvider>
    </QueryClientProvider>
  </MemoryRouter>
)

const title = (data: unknown) => (data as { status?: { widgetData?: { title?: string } } } | undefined)?.status?.widgetData?.title

const open = async () => {
  const hook = renderHook(() => ({ navigate: useNavigate(), query: useWidgetQuery(TABLE).queryResult }), { wrapper })
  await waitFor(() => { expect(title(hook.result.current.query.data)).toBe('day') })
  return hook
}

describe('useWidgetQuery — the previous selection’s answer', () => {
  it('stays, marked as the previous one, until the new answer is there', async () => {
    const hook = await open()
    act(() => { void hook.result.current.navigate('/things/one?view=month') })
    expect(title(hook.result.current.query.data)).toBe('day')
    expect(hook.result.current.query.isPlaceholderData).toBe(true)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    act(() => { release(answer('month')) })
    await waitFor(() => { expect(title(hook.result.current.query.data)).toBe('month') })
    expect(hook.result.current.query.isPlaceholderData).toBe(false)
  })

  it('is never drawn under another route', async () => {
    const hook = await open()
    act(() => { void hook.result.current.navigate('/things/two?view=month') })
    expect(hook.result.current.query.data).toBeUndefined()
    expect(hook.result.current.query.isPending).toBe(true)
  })

  it('goes when the new read fails', async () => {
    const hook = await open()
    act(() => { void hook.result.current.navigate('/things/one?view=month') })
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    act(() => { release(answer('boom', 403)) })
    await waitFor(() => { expect(hook.result.current.query.isError).toBe(true) })
    expect(hook.result.current.query.data).toBeUndefined()
  })
})
