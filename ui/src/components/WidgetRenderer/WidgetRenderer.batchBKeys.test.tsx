// @vitest-environment jsdom
/**
 * X2 step 3, batch B: the portal charts portal-agents, builders-page, clusters-page, marketplace-page and portal
 * (the shell) name their static text by catalog key (`app.agents.*`, `app.builders.*`, `app.clusters.*`,
 * `app.marketplace.*`, `app.portal.*`), beside the English literal. For ONE representative key per chart, a REAL
 * Button with the `labelKey` the chart ships goes through the REAL renderer and the REAL catalogs: Italian under
 * `it`, the English literal's text under `en`.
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

const CHARTS = [
  { chart: 'portal-agents', english: 'New agent', italian: 'Nuovo agente', key: 'app.agents.action.new-agent' },
  { chart: 'builders-page', english: 'Compose a blueprint', italian: 'Componi un blueprint', key: 'app.builders.blueprint.compose' },
  { chart: 'clusters-page', english: 'Register cluster', italian: 'Registra cluster', key: 'app.clusters.action.register' },
  { chart: 'marketplace-page', english: 'Ask Agentiko →', italian: 'Chiedi ad Agentiko →', key: 'app.marketplace.action.ask-agentiko' },
  { chart: 'portal', english: 'Create composition', italian: 'Crea composizione', key: 'app.portal.action.create-composition' },
] as const

describe.each(CHARTS)('the $chart button label follows the person\'s language', ({ english, italian, key }) => {
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  const data = { actions: {}, clickActionId: 'go', label: english, labelKey: key, type: 'default' }

  it('shows the Italian text under it', async () => {
    await setLocale('it')
    state.data = button(data)
    renderIt()
    expect(screen.getByText(italian)).toBeTruthy()
    expect(screen.queryByText(english)).toBeNull()
  })

  it('shows the English text under en', async () => {
    await setLocale('en')
    state.data = button(data)
    renderIt()
    expect(screen.getByText(english)).toBeTruthy()
    expect(screen.queryByText(italian)).toBeNull()
  })
})
