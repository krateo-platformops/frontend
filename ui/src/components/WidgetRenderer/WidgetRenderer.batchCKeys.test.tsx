// @vitest-environment jsdom
/**
 * X2 step 3, batch C: the portal's compositions-page, access-requests-page, incidents-page, blueprints-page,
 * alerts-page, service-desk-page, audit-page and blueprint-onboarding-page name their static text by catalog key (`app.<chart>.*`),
 * beside the English literal. For ONE representative key per chart, a REAL Button with the `labelKey` the
 * chart ships goes through the REAL renderer and the REAL catalogs: Italian under `it`, the English literal's
 * text under `en`, and the literal under `it` for a key with no entry.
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

/** One representative key per chart: [chart, key, English literal, Italian]. */
const CASES: ReadonlyArray<readonly [string, string, string, string]> = [
  ['compositions-page', 'app.compositions.detail.refresh', 'Refresh', 'Aggiorna'],
  ['access-requests-page', 'app.access-requests.actions.approve', 'Approve', 'Approva'],
  ['incidents-page', 'app.incidents.detail.close', 'Close', 'Chiudi'],
  ['blueprints-page', 'app.blueprints.detail.uninstall', 'Uninstall', 'Disinstalla'],
  ['alerts-page', 'app.alerts.detail.pause', 'Pause', 'Metti in pausa'],
  ['service-desk-page', 'app.service-desk.header.raise', 'Raise a request', 'Apri una richiesta'],
  ['audit-page', 'app.audit.header.ask-agentiko', 'Ask Agentiko →', 'Chiedi ad Agentiko →'],
  ['blueprint-onboarding-page', 'app.blueprint-onboarding.approve.title', 'Approve', 'Approva'],
]

describe('the batch C chart button labels follow the person\'s language', () => {
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  const data = (literal: string, key: string) => ({ actions: {}, clickActionId: 'go', label: literal, labelKey: key, type: 'default' })

  it.each(CASES)('%s: %s shows the Italian text under it', async (_chart, key, english, italian) => {
    await setLocale('it')
    state.data = button(data(english, key))
    renderIt()
    expect(screen.getByText(italian)).toBeTruthy()
    expect(screen.queryByText(english)).toBeNull()
  })

  it.each(CASES)('%s: %s shows the English text under en', async (_chart, key, english, italian) => {
    await setLocale('en')
    state.data = button(data(english, key))
    renderIt()
    expect(screen.getByText(english)).toBeTruthy()
    expect(screen.queryByText(italian)).toBeNull()
  })

  it.each(CASES)('%s: %s shows the literal under it when the key has no entry (a catalog that does not know it yet)', async (_chart, key, english) => {
    await setLocale('it')
    state.data = button(data(english, `${key}-not-a-key`))
    renderIt()
    expect(screen.getByText(english)).toBeTruthy()
  })
})
