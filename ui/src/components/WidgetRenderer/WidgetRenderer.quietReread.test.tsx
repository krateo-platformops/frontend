// @vitest-environment jsdom
/**
 * A list that already shows its entries and is read again (a live refresh, the planned read after the stream opens) is read silently: no loading sign
 * under it, no row that pushes the rest of the page down. Only a further page of the list shows one.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import ListModule from '../../widgets/List'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const state = vi.hoisted(() => ({ isFetching: false, isFetchingNextPage: false }))

vi.mock('react-intersection-observer', () => ({ useInView: () => ({ inView: false, ref: () => undefined }) }))
vi.mock('../../hooks/useWidgetQuery', () => {
  const widgetData = { allowedResources: [], dataSource: [{ label: 'success (12)' }], itemTemplate: { primaryText: '{label}' } }
  const data = {
    apiVersion: 'widgets.templates.krateo.io/v1beta1',
    kind: 'Listy',
    metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'l', namespace: 'ns', resourceVersion: '1', uid: 'u' },
    spec: { actions: {}, resourcesRefs: { items: [] }, widgetData },
    status: { resourcesRefs: { items: [] }, widgetData },
  }
  return {
    useWidgetQuery: () => ({
      isFetchingResourcesRefs: false,
      queryResult: { data, dataUpdatedAt: 1, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: state.isFetching, isFetchingNextPage: state.isFetchingNextPage, isLoading: false, isPending: false, isStale: false, refetch: () => Promise.resolve() },
      serverPagination: undefined,
      timedOut: false,
      widgetId: 'w',
    }),
  }
})
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ getFilteredData: (data: unknown[]) => data, isWidgetFilteredByProps: () => false }) }))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))

registerWidget(ListModule as unknown as WidgetModule<unknown>)

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})
afterEach(() => {
  cleanup()
  state.isFetching = false
  state.isFetchingNextPage = false
})

const drawn = (reading: Partial<typeof state>) => {
  Object.assign(state, reading)
  const { container } = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <App>
          <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>
            <WidgetRenderer widgetEndpoint='/call?resource=listies&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=l&namespace=ns' />
          </WidgetTransportProvider>
        </App>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // antd numbers the ids it makes; they say nothing about what is drawn.
  container.querySelectorAll('[id]').forEach((node) => { node.removeAttribute('id') })
  return container
}

describe('a list that is read again', () => {
  it('draws exactly what it drew before, with no loading sign', () => {
    const before = drawn({}).innerHTML
    expect(before).toContain('success (12)')
    cleanup()
    const during = drawn({ isFetching: true })
    expect(during.querySelector('.ant-spin-spinning')).toBeNull()
    expect(during.innerHTML).toBe(before)
  })

  it('CONTROL: a further page shows the loading sign', () => {
    expect(drawn({ isFetching: true, isFetchingNextPage: true }).querySelector('.ant-spin-spinning')).not.toBeNull()
  })
})
