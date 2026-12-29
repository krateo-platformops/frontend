// @vitest-environment jsdom
/**
 * WidgetRenderer applies `sessionPick` (utils/sessionPick) before the widget is drawn and before its message keys resolve: a stand-in
 * widget kind draws the data it is given.
 */
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { Widget, WidgetProps } from '../../types/Widget'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const WIDGET: Widget = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'PickProbe',
  metadata: { annotations: {}, creationTimestamp: '2026-01-01T00:00:00Z', generation: 1, name: 'probe', namespace: 'ns', resourceVersion: '1', uid: 'uid-probe' },
  spec: {} as never,
  status: {
    actions: {},
    resourcesRefs: { items: [] },
    widgetData: {
      rows: [{ n: 0 }, { n: 0 }],
      sessionPick: [
        { into: 'rows.0.n', removeWhenZero: 'rows.0', times: [Date.parse('2026-12-01T00:00:00Z')], value: 'previousLogin' },
        { into: 'rows.1.n', removeWhenZero: 'rows.1', times: [Date.parse('2026-12-21T00:00:00Z'), Date.parse('2026-12-22T00:00:00Z')], value: 'previousLogin' },
      ],
    },
  },
}

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: {
      data: WIDGET,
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
    widgetId: 'probe-id',
  }),
}))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))

vi.mock('../FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ isWidgetFilteredByProps: () => false }),
}))

const Probe = ({ widgetData }: WidgetProps<{ rows: { n: number }[] }>) => <p data-testid='probe'>{widgetData.rows.map((row) => row.n).join(',') || 'none'}</p>

registerWidget({ component: Probe, kind: 'PickProbe' } as unknown as WidgetModule)

const renderProbe = () => render(
  <MemoryRouter>
    <App>
      <WidgetRenderer widgetEndpoint='/call?resource=pickprobes&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=probe&namespace=ns' />
    </App>
  </MemoryRouter>,
)

afterEach(() => {
  cleanup()
  localStorage.clear()
})

describe('WidgetRenderer and sessionPick', () => {
  it('gives the widget the counts since the previous sign-in the session holds', () => {
    localStorage.setItem('K_user', JSON.stringify({ previousLogin: '2026-12-20T00:00:00Z', user: { username: 'ada' } }))
    expect(renderProbe().getByTestId('probe').textContent).toBe('2')
  })

  it('gives it no row without a previous sign-in', () => {
    expect(renderProbe().getByTestId('probe').textContent).toBe('none')
  })
})
