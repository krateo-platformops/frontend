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
import { createAnonymousTransport } from '../public/anonymousTransport'
import { WidgetTransportProvider, type WidgetTransport } from '../transport/widgetTransport'

import { refreshManager } from './refreshSse'
import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: true } } }),
}))

const PANEL = '/call?resource=alerts&apiVersion=widgets.templates.krateo.io/v1beta1&name=probe-result&namespace=krateo-system'
const fetchMock = vi.fn((_url: string, _init?: RequestInit): Promise<Response> => Promise.resolve(new Response(JSON.stringify({ kind: 'Alert', status: { widgetData: {} } }), { headers: { 'Content-Type': 'application/json', 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': 'widgets/krateo-system/probe-result' }, status: 200 })))

beforeEach(() => {
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

/** A signed-in transport over the mocked fetch: live channels allowed, a session to open them with. */
const SIGNED_IN: WidgetTransport = {
  ...createAnonymousTransport(),
  fetch: (url, init) => fetchMock(url, init),
  identity: 'signed-in',
  live: true,
  session: { getAccessToken: () => 'token', resume: () => Promise.resolve('resumed') } as unknown as WidgetTransport['session'],
  writes: true,
}

const wrapper = ({ children }: { children: ReactNode }) => (
  <MemoryRouter initialEntries={['/registries/add']}>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
      <WidgetTransportProvider value={SIGNED_IN}><PageActionExtrasProvider>{children}</PageActionExtrasProvider></WidgetTransportProvider>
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

  it('arms live refresh for a read that carries them, with the value in the coordinates and flagged body-only', async () => {
    const arm = vi.spyOn(refreshManager, 'arm')
    const hook = renderHook(useBoth, { wrapper })
    await waitFor(() => { expect(hook.result.current.query.queryResult.isSuccess).toBe(true) })
    act(() => { hook.result.current.writer.set({ probeUrl: 'https://registry.example/charts' }) })
    await waitFor(() => { expect(arm.mock.calls.some(([, coords, , , bodyOnly]) => bodyOnly === true && JSON.stringify(coords.extras).includes('registry.example'))).toBe(true) })
    arm.mockRestore()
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
