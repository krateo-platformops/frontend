// @vitest-environment jsdom

/**
 * `hidden: true` in a widget's data (declared by Card): the widget says, from the data it reads, that it is not needed. Nothing is drawn, not a frame and
 * not a gap, and its children are not mounted, so they are not requested. The same widget with `hidden: false` or without the key is drawn as before.
 * Through the real renderer and the real Card, with the children mocked so that what the card mounts is recorded.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import CardModule from '../../widgets/Card'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))
const mounted: string[] = vi.hoisted(() => [])

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: (endpoint: string) => {
    if (!endpoint.includes('name=card')) { mounted.push(endpoint) }
    return {
      isFetchingResourcesRefs: false,
      queryResult: { data: endpoint.includes('name=card') ? state.data : undefined, dataUpdatedAt: 1, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: false, isPending: false, isStale: false, refetch: () => Promise.resolve() },
      serverPagination: undefined,
      timedOut: false,
      widgetId: 'w',
    }
  },
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))

registerWidget(CardModule as unknown as WidgetModule<unknown>)

afterEach(() => {
  cleanup()
  mounted.length = 0
})

const ITEM = { allowed: true, apiVersion: 'widgets.templates.krateo.io/v1beta1', id: 'tiles', name: 'tiles', namespace: 'ns', path: '/call?resource=listies&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=tiles&namespace=ns', resource: 'listies', verb: 'GET' }

const card = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Card',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'card', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { actions: {}, resourcesRefs: { items: [ITEM] }, widgetData },
  status: { resourcesRefs: { items: [ITEM] }, widgetData },
} as unknown as Widget)

const renderIt = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>
          <WidgetRenderer widgetEndpoint='/call?resource=cards&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=card&namespace=ns' />
        </WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>,
)

describe('a card that says it is hidden', () => {
  it('draws nothing at all: no frame, no title, no body', () => {
    state.data = card({ hidden: true, items: [{ resourceRefId: 'tiles' }], title: 'Health of compositions' })
    const { container } = renderIt()
    expect(container.textContent).toBe('')
    expect(container.querySelector('.ant-card')).toBeNull()
    expect(screen.queryByText('Health of compositions')).toBeNull()
  })

  it('requests none of the widgets it lists', () => {
    state.data = card({ hidden: true, items: [{ resourceRefId: 'tiles' }], title: 'Health of compositions' })
    renderIt()
    expect(mounted).toEqual([])
  })

  it('CONTROL: the same card with hidden false, and with no hidden, is drawn and asks for its child', () => {
    for (const widgetData of [{ hidden: false, items: [{ resourceRefId: 'tiles' }], title: 'Health of compositions' }, { items: [{ resourceRefId: 'tiles' }], title: 'Health of compositions' }]) {
      state.data = card(widgetData)
      const { container } = renderIt()
      expect(container.querySelector('.ant-card')).not.toBeNull()
      expect(screen.getByText('Health of compositions')).toBeTruthy()
      expect(mounted.length).toBeGreaterThan(0)
      cleanup()
      mounted.length = 0
    }
  })
})
