// @vitest-environment jsdom
/**
 * X2 step 3 pilot: the portal's dashboard-page names its static text by catalog key (`app.dashboard.*`),
 * beside the English literal. A REAL Button, with the `labelKey` the chart ships, goes through the REAL
 * renderer and the REAL catalogs here: Italian under `it`, the English literal's text under `en`.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n/locale'
import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import ButtonModule from '../../widgets/Button'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: {
      data: state.data,
      dataUpdatedAt: 1,
      error: null,
      fetchNextPage: () => Promise.resolve(),
      hasNextPage: false,
      isFetching: false,
      isFetchingNextPage: false,
      isLoading: false,
      isPending: false,
      isStale: false,
      refetch: () => Promise.resolve(),
    },
    serverPagination: undefined,
    timedOut: false,
    widgetId: 'w',
  }),
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

registerWidget(ButtonModule as unknown as WidgetModule<unknown>)

const ENDPOINT = '/call?resource=badges&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=b&namespace=ns'

const button = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Button',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'b', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { actions: {}, resourcesRefs: { items: [] }, widgetData },
  status: { resourcesRefs: { items: [] }, widgetData },
} as unknown as Widget)

const renderIt = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={signedInTransport}>
          <WidgetRenderer widgetEndpoint={ENDPOINT} />
        </WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>,
)

describe('the dashboard-page button label follows the person\'s language', () => {
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  const data = { actions: {}, clickActionId: 'customize', label: 'Customize', labelKey: 'app.dashboard.customize.label', type: 'default' }

  it('shows the Italian text under it', async () => {
    await setLocale('it')
    state.data = button(data)
    renderIt()
    expect(screen.getByText('Personalizza')).toBeTruthy()
    expect(screen.queryByText('Customize')).toBeNull()
  })

  it('shows the English text under en', async () => {
    await setLocale('en')
    state.data = button(data)
    renderIt()
    expect(screen.getByText('Customize')).toBeTruthy()
    expect(screen.queryByText('Personalizza')).toBeNull()
  })

  it('shows the literal under it when the key has no entry (a catalog that does not know it yet)', async () => {
    await setLocale('it')
    state.data = button({ ...data, labelKey: 'app.dashboard.customize.not-a-key' })
    renderIt()
    expect(screen.getByText('Customize')).toBeTruthy()
  })
})
