// @vitest-environment jsdom
/**
 * A drawer opened from a row, on a page whose Select stands for a default: the widget inside reads
 * with the ROW's extras and NOT the page's default (context/WidgetExtrasContext resets
 * context/PageDefaultsContext at the drawer boundary). The control is the page's own widget, which
 * does carry the default, so the absence in the drawer is not an instrument that sees nothing.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { PageRootProvider } from '../../context/PageRootContext'
import { useWidgetQuery } from '../../hooks/useWidgetQuery'
import Select from '../Select/Select'

import Drawer, { closeDrawer, openDrawer } from './Drawer'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', SNOWPLOW_IDENTITY_INJECTION: 'true', WIDGET_LIVE_REFRESH_ENABLED: false } } }),
}))
// The drawer's widget is a reader of its own endpoint: what it sends is what a widget inside would.
vi.mock('../../components/WidgetRenderer', () => {
  const DrawerWidget = ({ widgetEndpoint }: { widgetEndpoint: string }) => {
    useWidgetQuery(widgetEndpoint)
    return <div>drawer-widget</div>
  }
  return { default: DrawerWidget }
})
vi.stubGlobal('ResizeObserver', class {
  disconnect = vi.fn()
  observe = vi.fn()
  unobserve = vi.fn()
})
vi.stubGlobal('matchMedia', (query: string) => ({
  addEventListener: vi.fn(),
  addListener: vi.fn(),
  dispatchEvent: vi.fn(() => false),
  matches: false,
  media: query,
  onchange: null,
  removeEventListener: vi.fn(),
  removeListener: vi.fn(),
}))

const fetchMock = vi.fn((_input: string): Promise<Response> => Promise.resolve(new Response(JSON.stringify({ kind: 'Table', status: { widgetData: {} } }), { headers: { 'Content-Type': 'application/json' }, status: 200 })))
afterEach(() => {
  act(() => { closeDrawer() })
  cleanup()
  fetchMock.mockClear()
})

const extrasOf = (name: string): Array<Record<string, unknown>> => fetchMock.mock.calls
  .map(([input]) => new URL(input))
  .filter((url) => url.searchParams.get('name') === name)
  .map((url) => JSON.parse(url.searchParams.get('extras') ?? '{}') as Record<string, unknown>)

const PAGE_WIDGET = '/call?resource=tables&apiVersion=widgets.templates.krateo.io/v1beta1&name=usage&namespace=krateo-system'
const ROW_WIDGET = '/call?resource=forms&apiVersion=widgets.templates.krateo.io/v1beta1&name=fix&namespace=krateo-system'

const Reader = () => {
  useWidgetQuery(PAGE_WIDGET)
  return null
}

describe('a drawer on a page with a defaulted Select', () => {
  it('sends the row extras and not the page\'s default; the page\'s own widget still carries it', async () => {
    vi.stubGlobal('fetch', fetchMock)
    render(
      <MemoryRouter initialEntries={['/usage']}>
        <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })}>
          <PageRootProvider endpoint='/call?page'>
            <Select
              resourcesRefs={{ items: [] }}
              uid='u'
              widgetData={{ defaultValue: '2026-12', name: 'month', options: [{ label: 'December 2026', value: '2026-12' }], queryParam: 'month' }}
            />
            <Reader />
            <Drawer />
          </PageRootProvider>
        </QueryClientProvider>
      </MemoryRouter>,
    )
    await waitFor(() => { expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-12' }) })

    act(() => { openDrawer({ extras: { policy: 'no-latest-tag' }, title: 'Fix', widgetEndpoint: ROW_WIDGET }) })
    await waitFor(() => { expect(extrasOf('fix')).not.toHaveLength(0) })
    await new Promise((resolve) => { setTimeout(resolve, 300) })

    const inDrawer = extrasOf('fix')
    expect(inDrawer.at(-1)).toMatchObject({ policy: 'no-latest-tag' })
    expect(inDrawer.map((extras) => extras.month)).toEqual(inDrawer.map(() => undefined))
    // Control: the page's widget, outside the drawer, still reads the default.
    expect(extrasOf('usage').at(-1)).toMatchObject({ month: '2026-12' })
  })
})
