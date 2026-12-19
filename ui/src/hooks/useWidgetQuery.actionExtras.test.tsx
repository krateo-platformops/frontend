// @vitest-environment jsdom
/**
 * The page's ACTION extras (what an action's `onSuccessSetExtras` handed it) reach a widget's read in the BODY (POST /call/read),
 * never in a URL, and set after a read they make the widget read again. With none set, the read is the GET it always was.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageActionExtrasProvider, usePageActionExtrasWriter } from '../context/PageActionExtrasContext'

import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))

const PANEL = '/call?resource=alerts&apiVersion=widgets.templates.krateo.io/v1beta1&name=probe-result&namespace=krateo-system'
const fetchMock = vi.fn((_url: string, _init?: RequestInit): Promise<Response> => Promise.resolve(new Response(JSON.stringify({ kind: 'Alert', status: { widgetData: {} } }), { headers: { 'Content-Type': 'application/json' }, status: 200 })))

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/registries/add']}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
      <PageActionExtrasProvider>{children}</PageActionExtrasProvider>
    </QueryClientProvider>
  </MemoryRouter>
)

const useBoth = () => ({ query: useWidgetQuery(PANEL), writer: usePageActionExtrasWriter() })

describe('a widget read with action extras', () => {
  it('is a GET with no extras while none is set', async () => {
    const hook = renderHook(useBoth, { wrapper })
    await waitFor(() => { expect(hook.result.current.query.queryResult.isSuccess).toBe(true) })
    const [[url, init]] = fetchMock.mock.calls
    expect(String(url)).not.toContain('/call/read')
    expect(init?.method ?? 'GET').toBe('GET')
  })

  it('reads again once an action set one, through POST /call/read with the value in the body and in no URL', async () => {
    const hook = renderHook(useBoth, { wrapper })
    await waitFor(() => { expect(hook.result.current.query.queryResult.isSuccess).toBe(true) })
    act(() => { hook.result.current.writer.set({ probeUrl: 'https://registry.example/charts' }) })
    await waitFor(() => { expect(fetchMock.mock.calls.length).toBeGreaterThan(1) })
    const calls = fetchMock.mock.calls.map(([url, init]) => ({ body: typeof init?.body === 'string' ? init.body : '', method: init?.method ?? 'GET', url: String(url) }))
    const second = calls[calls.length - 1]
    expect(second.method).toBe('POST')
    expect(second.url).toContain('/call/read')
    expect(second.body).toContain('registry.example')
    expect(calls.map((call) => call.url).join('\n')).not.toContain('registry.example')
    expect(calls.map((call) => call.url).join('\n')).not.toContain('probeUrl')
  })
})
