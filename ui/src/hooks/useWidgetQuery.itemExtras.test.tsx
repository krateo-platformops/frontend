// @vitest-environment jsdom
/**
 * A resourcesRefs item's own `extras` (snowplow `ResourceRefResult.extras`, next to `path`): the same
 * widget repeated per item is read with each item's extras, so each is its own react-query key and
 * its own `/refreshes` coordinate, and the coordinate is compared with what the SAME request sent.
 * Providers nest: the item's extras win over the ones inherited from the enclosing subtree.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, renderHook, waitFor } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { ItemExtrasProvider, WidgetExtrasProvider } from '../context/WidgetExtrasContext'
import { type WidgetTransport, WidgetTransportProvider } from '../transport/widgetTransport'

import { __resetRefreshEntries, getRefreshEntry } from './refreshSse'
import { useWidgetQuery } from './useWidgetQuery'

vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: true } } }),
}))

const TILE = '/call?resource=panels&apiVersion=widgets.templates.krateo.io/v1beta1&name=currency-tile&namespace=ns'
const answer = () => new Response(JSON.stringify({ kind: 'Panel', metadata: { name: 'currency-tile' }, status: { widgetData: {} } }), {
  headers: { 'Content-Type': 'application/json', 'X-Snowplow-Refresh-Class': 'widgets', 'X-Snowplow-Refresh-Key': 'k' },
  status: 200,
})
const fetchMock = vi.fn((): Promise<Response> => Promise.resolve(answer()))
const signedIn = { fetch: (url: string, init?: RequestInit) => fetch(url, init), identity: 'signed-in', live: true, onUnauthorized: () => undefined, writes: true } as unknown as WidgetTransport

beforeEach(() => {
  __resetRefreshEntries()
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const wrapperOf = (wrap: (children: ReactNode) => ReactNode) => ({ children }: { children: ReactNode }) => (
  <MemoryRouter>
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <WidgetTransportProvider value={signedIn}>{wrap(children)}</WidgetTransportProvider>
    </QueryClientProvider>
  </MemoryRouter>
)

/** Reads TILE once under `wrap`; returns what it sent, its query key and its refresh coordinates. */
const read = async (wrap: (children: ReactNode) => ReactNode) => {
  const hook = renderHook(() => useWidgetQuery(TILE), { wrapper: wrapperOf(wrap) })
  await waitFor(() => { expect(getRefreshEntry(hook.result.current.widgetId)).toBeDefined() })
  const entry = getRefreshEntry(hook.result.current.widgetId)!
  const sent = new URL(String((fetchMock.mock.calls.at(-1) as unknown as [string])[0])).searchParams.get('extras')
  // The coordinates are compared with what the SAME request sent, not with a literal.
  expect(entry.coords.extras).toEqual(sent === null ? undefined : JSON.parse(sent))
  const { widgetId } = hook.result.current
  cleanup()
  return { coords: entry.coords.extras, sent, widgetId }
}

const item = (extras?: Record<string, string>) => (children: ReactNode) => <ItemExtrasProvider extras={extras}>{children}</ItemExtrasProvider>

describe('the same widget repeated with each item\'s extras', () => {
  it('two items are two reads, two query keys and two refresh coordinates', async () => {
    const eur = await read(item({ currency: 'EUR' }))
    const usd = await read(item({ currency: 'USD' }))
    expect(eur.sent).toBe('{"currency":"EUR"}')
    expect(usd.sent).toBe('{"currency":"USD"}')
    expect(eur.widgetId).not.toBe(usd.widgetId)
    expect(eur.coords).toEqual({ currency: 'EUR' })
    expect(usd.coords).toEqual({ currency: 'USD' })
  })

  it('an item without extras is read exactly as before: no extras, the same key as a bare read', async () => {
    const bare = await read((children) => children)
    const none = await read(item(undefined))
    const empty = await read(item({}))
    expect(bare.sent).toBeNull()
    expect(none).toEqual(bare)
    expect(empty).toEqual(bare)
  })
})

describe('nested extras', () => {
  it('the item\'s extras win over the enclosing subtree\'s on a shared key, and the rest is inherited', async () => {
    const nested = await read((children) => (
      <WidgetExtrasProvider extras={{ currency: 'outer', month: '2026-12' }}>
        <ItemExtrasProvider extras={{ currency: 'EUR' }}>{children}</ItemExtrasProvider>
      </WidgetExtrasProvider>
    ))
    expect(JSON.parse(nested.sent!)).toEqual({ currency: 'EUR', month: '2026-12' })
  })

  it('without an item\'s extras the subtree\'s are read as they are', async () => {
    const inherited = await read((children) => (
      <WidgetExtrasProvider extras={{ month: '2026-12' }}>
        <ItemExtrasProvider extras={undefined}>{children}</ItemExtrasProvider>
      </WidgetExtrasProvider>
    ))
    expect(inherited.sent).toBe('{"month":"2026-12"}')
  })
})
