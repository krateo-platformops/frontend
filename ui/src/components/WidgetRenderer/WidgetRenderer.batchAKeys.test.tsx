// @vitest-environment jsdom
/**
 * X2 step 3, batch A: the portal's observability-page, reviews-page, settings-page, resources-page and
 * search-page name their static text by catalog key (`app.<chart>.*`), beside the English literal. For ONE
 * representative key per chart, a REAL widget of the kind the chart puts it on, with the `<field>Key` the chart
 * ships, goes through the REAL renderer and the REAL catalogs here: Italian under `it`, the English
 * literal's text under `en`.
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
import PageHeaderModule from '../../widgets/PageHeader'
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
registerWidget(PageHeaderModule as unknown as WidgetModule<unknown>)

const ENDPOINT = '/call?resource=badges&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=b&namespace=ns'

const widget = (kind: string, widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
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

/** One representative key per chart: the widget kind it sits on, the widget's data as the chart ships it, and both texts. */
const CASES = [
  {
    chart: 'observability-page',
    data: { actions: {}, clickActionId: 'ask', label: 'Ask Agentiko →', labelKey: 'app.observability.ask-agentiko.label', type: 'default' },
    english: 'Ask Agentiko →',
    italian: 'Chiedi ad Agentiko →',
    kind: 'Button',
  },
  {
    chart: 'reviews-page',
    data: { actions: {}, clickActionId: 'run', label: 'Run review now', labelKey: 'app.reviews.run-now.label', type: 'default' },
    english: 'Run review now',
    italian: 'Esegui subito la revisione',
    kind: 'Button',
  },
  {
    chart: 'settings-page',
    data: { actions: {}, clickActionId: 'add', label: 'Add user', labelKey: 'app.settings.users.add', type: 'default' },
    english: 'Add user',
    italian: 'Aggiungi utente',
    kind: 'Button',
  },
  {
    chart: 'resources-page',
    data: { actions: {}, clickActionId: 'clear', label: 'Clear create-pending annotation', labelKey: 'app.resources.create-pending.clear', type: 'default' },
    english: 'Clear create-pending annotation',
    italian: 'Rimuovi l’annotazione create-pending',
    kind: 'Button',
  },
  {
    chart: 'search-page',
    data: { items: [], title: 'Search results', titleKey: 'app.search.header.title' },
    english: 'Search results',
    italian: 'Risultati della ricerca',
    kind: 'PageHeader',
  },
] as const

describe.each(CASES)('the $chart text follows the person\'s language', ({ data, english, italian, kind }) => {
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  it('shows the Italian text under it', async () => {
    await setLocale('it')
    state.data = widget(kind, data)
    renderIt()
    expect(screen.getByText(italian)).toBeTruthy()
    expect(screen.queryByText(english)).toBeNull()
  })

  it('shows the English text under en', async () => {
    await setLocale('en')
    state.data = widget(kind, data)
    renderIt()
    expect(screen.getByText(english)).toBeTruthy()
    expect(screen.queryByText(italian)).toBeNull()
  })
})
