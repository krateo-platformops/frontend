// @vitest-environment jsdom
/**
 * `hidden` on a Table: a page that lists a table directly lets the table say, from its own answer, that there is nothing to show (the page says why
 * elsewhere). Before the field the page needed a frame that read the same data first, and the table only asked once the frame had its answer.
 * The renderer applies `hidden` to every kind; the Table has to DECLARE it, or the strict CRD drops it from the resource.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from '../../components/WidgetRenderer/WidgetRenderer'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import { registerWidget } from '../registry'
import type { WidgetModule } from '../widget-module'

import schema from './Table.schema.json'

import TableModule from '.'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: { data: state.data, dataUpdatedAt: 1, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: false, isPending: false, isStale: false, refetch: () => Promise.resolve() },
    serverPagination: undefined,
    timedOut: false,
    widgetId: 'w',
  }),
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

registerWidget(TableModule as unknown as WidgetModule<unknown>)

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver ??= class { disconnect() { /* nothing to stop */ } observe() { /* nothing to watch */ } unobserve() { /* nothing to stop */ } }
})
afterEach(() => {
  cleanup()
  state.data = undefined
})

const drawn = (widgetData: Record<string, unknown>) => {
  const data = { allowedResources: [], columns: [{ title: 'User', valueKey: 'user' }], dataSource: [], ...widgetData }
  state.data = {
    apiVersion: 'widgets.templates.krateo.io/v1beta1',
    kind: 'Table',
    metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 't', namespace: 'ns', resourceVersion: '1', uid: 'u' },
    spec: { actions: {}, resourcesRefs: { items: [] }, widgetData: data },
    status: { resourcesRefs: { items: [] }, widgetData: data },
  }
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <App>
          <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>
            <WidgetRenderer widgetEndpoint='/call?resource=tables&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=t&namespace=ns' />
          </WidgetTransportProvider>
        </App>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  return container.querySelector('.ant-app')?.innerHTML ?? ''
}

describe('hidden on a Table', () => {
  it('is a field of the Table', () => {
    expect(schema.properties.spec.properties.widgetData.properties).toHaveProperty('hidden.type', 'boolean')
  })

  it('true: nothing is drawn', () => {
    expect(drawn({ hidden: true })).toBe('')
  })

  it.each([{}, { hidden: false }])('CONTROL: with %o the empty table is drawn and says so', (widgetData) => {
    expect(drawn(widgetData)).toContain('ant-table')
  })
})
