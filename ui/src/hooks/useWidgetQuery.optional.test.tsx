// @vitest-environment jsdom
/**
 * An optional widget (a Layout's effect: the tenant Theme, absent until an admin first saves one):
 * its 404 is read once and left, and the write that creates it makes its query read again, so the
 * admin sees the theme without a reload. After every write the engine invalidates all widget queries
 * (useHandleActions: invalidateQueries, key ['widgets']); this runs that same invalidation against the
 * real hook. The controls are the same read without `optional`, and the same read of a widget that is
 * not there when nothing invalidates.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

const THEME = '/call?resource=themes&apiVersion=widgets.templates.krateo.io/v1beta1&name=app-theme&namespace=krateo-system'
const theme = { kind: 'Theme', metadata: { name: 'app-theme' }, status: { widgetData: { token: { colorPrimary: '#ff0000' } } } }

let themeExists = false
const fetchMock = vi.fn((): Promise<Response> => Promise.resolve(themeExists
  ? new Response(JSON.stringify(theme), { headers: { 'Content-Type': 'application/json' }, status: 200 })
  : new Response(JSON.stringify({ code: 404, kind: 'Status', message: 'not found', status: 'Failure' }), { headers: { 'Content-Type': 'application/json' }, status: 404 })))

beforeEach(() => {
  themeExists = false
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const harness = (client: QueryClient) => ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/settings']}>
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  </MemoryRouter>
)
const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })

describe('an optional widget that does not exist yet', () => {
  it('is read once, and is an error the renderer can read as "nothing to apply"', async () => {
    const hook = renderHook(() => useWidgetQuery(THEME, { optional: true }), { wrapper: harness(client()) })
    await waitFor(() => { expect(hook.result.current.queryResult.isError).toBe(true) })
    expect((hook.result.current.queryResult.error as { status?: number }).status).toBe(404)
    // Past the first retry delay (700 ms) nothing has asked again.
    await new Promise((resolve) => { setTimeout(resolve, 1100) })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('CONTROL: the same 404 on a widget that is not optional is asked for again', async () => {
    renderHook(() => useWidgetQuery(THEME), { wrapper: harness(client()) })
    await waitFor(() => { expect(fetchMock.mock.calls.length).toBeGreaterThan(1) }, { timeout: 3000 })
  })

  it('reads again when a write invalidates the widget queries, and then has the theme', async () => {
    const queryClient = client()
    const hook = renderHook(() => useWidgetQuery(THEME, { optional: true }), { wrapper: harness(queryClient) })
    await waitFor(() => { expect(hook.result.current.queryResult.isError).toBe(true) })

    // The admin saves: the Theme now exists, and the engine invalidates ['widgets'].
    themeExists = true
    await queryClient.invalidateQueries({ queryKey: ['widgets'] })

    await waitFor(() => { expect(hook.result.current.queryResult.data).toMatchObject({ status: { widgetData: { token: { colorPrimary: '#ff0000' } } } }) })
    expect(hook.result.current.queryResult.isError).toBe(false)
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })

  it('CONTROL: with no write (no invalidation) it stays unread: nothing polls for the theme', async () => {
    const hook = renderHook(() => useWidgetQuery(THEME, { optional: true }), { wrapper: harness(client()) })
    await waitFor(() => { expect(hook.result.current.queryResult.isError).toBe(true) })
    themeExists = true
    await new Promise((resolve) => { setTimeout(resolve, 1100) })
    expect(hook.result.current.queryResult.data).toBeUndefined()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })
})
