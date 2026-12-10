// @vitest-environment jsdom
/**
 * The `/refreshes` coordinates of a widget are taken from the request URL of the read itself
 * (widgetRequest.ts: recordRefreshHeaders(…, requestUrl.searchParams, …)), so they carry exactly the
 * `?extras=` the read sent, drawer or modal row extras included. Snowplow keys the refresh on the
 * extras of the read (snowplow#1792): a coordinate with other extras would never match the cell.
 * A widget outside any drawer arms with what it always did.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { WidgetExtrasProvider } from '../context/WidgetExtrasContext'
import { WidgetTransportProvider, type WidgetTransport } from '../transport/widgetTransport'

import { __resetRefreshEntries, getRefreshEntry } from './refreshSse'
import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: true } } }),
}))

const FORM = '/call?resource=forms&apiVersion=widgets.templates.krateo.io/v1beta1&name=fix-tag&namespace=ns'
const answer = () => new Response(JSON.stringify({ kind: 'Form', metadata: { name: 'fix-tag' }, status: { widgetData: {} } }), {
  headers: { 'Content-Type': 'application/json', 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': 'k' },
  status: 200,
})
const signedIn = { fetch: (url: string, init?: RequestInit) => fetch(url, init), identity: 'signed-in', live: true, onUnauthorized: () => undefined, writes: true } as unknown as WidgetTransport
const fetchMock = vi.fn((): Promise<Response> => Promise.resolve(answer()))

beforeEach(() => {
  __resetRefreshEntries()
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const inScope = (extras?: Record<string, unknown>) => ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <WidgetTransportProvider value={signedIn}>
        {extras ? <WidgetExtrasProvider extras={extras}>{children}</WidgetExtrasProvider> : children}
      </WidgetTransportProvider>
    </QueryClientProvider>
  </MemoryRouter>
)

const armed = async (extras?: Record<string, unknown>) => {
  const hook = renderHook(() => useWidgetQuery(FORM), { wrapper: inScope(extras) })
  await waitFor(() => { expect(getRefreshEntry(hook.result.current.widgetId)).toBeDefined() })
  const entry = getRefreshEntry(hook.result.current.widgetId)!
  const sent = new URL(String((fetchMock.mock.calls.at(-1) as unknown as [string])[0])).searchParams.get('extras')
  // The coordinates are compared with what the SAME request sent, parsed from the recorded URL, not with a literal:
  // a second builder that disagreed with the read could not pass by coincidence.
  expect(entry.coords.extras).toEqual(sent === null ? undefined : JSON.parse(sent))
  return { entry, sent }
}

describe('refresh coordinates carry the read\'s extras', () => {
  it('a widget inside a drawer or modal subscribes with the row extras its read sent', async () => {
    const { entry, sent } = await armed({ rowName: 'web-1' })
    expect(sent).toBe('{"rowName":"web-1"}')
    expect(entry.coords.extras).toEqual({ rowName: 'web-1' })
    expect(JSON.stringify(entry.coords.extras)).toBe(sent)
  })

  it('two rows are two coordinates', async () => {
    const first = await armed({ rowName: 'web-1' })
    cleanup()
    const second = await armed({ rowName: 'web-2' })
    expect(first.entry.coords.extras).not.toEqual(second.entry.coords.extras)
  })

  it('a page widget subscribes with no extras, as before', async () => {
    const { entry, sent } = await armed()
    expect(sent).toBeNull()
    expect(entry.coords.extras).toBeUndefined()
  })
})
