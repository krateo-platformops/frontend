// @vitest-environment jsdom
/**
 * Issue #317 step 1: the generic `<field>Key` resolution happens in WidgetRenderer, once, for every
 * kind. A REAL Badge goes through the REAL renderer here (only the fetch is stood in for), so this
 * proves the wiring and not just the resolver.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import BadgeModule from '../../widgets/Badge'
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
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

registerWidget(BadgeModule as unknown as WidgetModule<unknown>)

const ENDPOINT = '/call?resource=badges&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=b&namespace=ns'

const badge = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Badge',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'b', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { actions: {}, resourcesRefs: { items: [] }, widgetData },
  status: { resourcesRefs: { items: [] }, widgetData },
} as unknown as Widget)

const renderIt = () => render(
  <MemoryRouter>
    <App>
      <WidgetTransportProvider value={signedInTransport}>
        <WidgetRenderer widgetEndpoint={ENDPOINT} />
      </WidgetTransportProvider>
    </App>
  </MemoryRouter>,
)

describe('WidgetRenderer resolves <field>Key before the widget sees its data', () => {
  beforeEach(() => {
    i18n.addResources('en', 'translation', { 'badge.text': 'From the catalog' })
  })
  afterEach(() => {
    cleanup()
    i18n.removeResourceBundle('en', 'translation')
  })

  it('a widget with no *Key renders exactly as before', () => {
    state.data = badge({ status: 'success', text: 'Plain literal' })
    const { container } = renderIt()
    expect(screen.getByText('Plain literal')).toBeTruthy()
    expect(container.innerHTML).toContain('Plain literal')
  })

  it('the catalog text replaces the literal when the key has an entry', () => {
    state.data = badge({ status: 'success', text: 'Plain literal', textKey: 'badge.text' })
    renderIt()
    expect(screen.getByText('From the catalog')).toBeTruthy()
    expect(screen.queryByText('Plain literal')).toBeNull()
  })

  it('the literal is shown when the key has no entry yet', () => {
    state.data = badge({ status: 'success', text: 'Plain literal', textKey: 'badge.not-yet' })
    renderIt()
    expect(screen.getByText('Plain literal')).toBeTruthy()
  })

  it('does not alter the fetched widget (the cache holds what the server sent)', () => {
    const fetched = badge({ status: 'success', text: 'Plain literal', textKey: 'badge.text' })
    state.data = fetched
    renderIt()
    expect((fetched.status as { widgetData: Record<string, unknown> }).widgetData.textKey).toBe('badge.text')
    expect((fetched.status as { widgetData: Record<string, unknown> }).widgetData.text).toBe('Plain literal')
  })
})
