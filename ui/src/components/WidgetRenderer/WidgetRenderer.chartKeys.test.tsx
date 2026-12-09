// @vitest-environment jsdom
/**
 * X2: the text a chart draws inside its free-form G2 config follows the person's language.
 *
 * `axis`, `annotations` and `scale` are `additionalProperties: true` in the LineChart and BarChart schemas,
 * so there is no schema field to mark `x-krateo-translatable`: the sibling-key rule (resolveMessageKeys)
 * walks the whole widgetData at any depth and resolves `<name>Key` beside `<name>` whenever `<name>` is a
 * translatable field name (`title`, `text`, `label`). These tests pin that for each chart text field a
 * portal chart carries, through the REAL renderer, the REAL charts (G2 mocked to a prop recorder, as in
 * LineChart.test.tsx) and TEST-ONLY catalog entries added at runtime (never to the shipped catalogs).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { setLocale } from '../../i18n/locale'
import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import BarChartModule from '../../widgets/BarChart'
import LineChartModule from '../../widgets/LineChart'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))
const recorded = vi.hoisted(() => ({ bar: [] as Record<string, unknown>[], line: [] as Record<string, unknown>[] }))

vi.mock('@ant-design/plots', () => ({
  Column: (props: Record<string, unknown>) => { recorded.bar.push(props); return null },
  Line: (props: Record<string, unknown>) => { recorded.line.push(props); return null },
}))
vi.mock('../../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => ({ ref: () => undefined, width: 600 }) }))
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

registerWidget(LineChartModule as unknown as WidgetModule<unknown>)
registerWidget(BarChartModule as unknown as WidgetModule<unknown>)

const ENDPOINT = '/call?resource=linecharts&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=c&namespace=ns'
const BUNDLE = 'translation'

const chart = (kind: 'LineChart' | 'BarChart', widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind,
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'c', namespace: 'ns', resourceVersion: '1', uid: 'u' },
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

const lastOf = async (list: Record<string, unknown>[]) => {
  await waitFor(() => expect(list.length, 'the chart never rendered').toBeGreaterThan(0))
  return list[list.length - 1]
}

type Axis = { x?: { title?: unknown; titleKey?: unknown }; y?: { title?: unknown } }
type Item = { name: string } | null
type Tooltip = { items?: ((row: Record<string, unknown>) => Item)[] }

describe('chart text inside axis, tooltipFields and annotations follows the person\'s language', () => {
  beforeEach(() => {
    i18n.addResources('en', BUNDLE, { 'test.chart.annotation': 'now', 'test.chart.axis-x': 'cores', 'test.chart.axis-y': 'change requests', 'test.chart.tooltip': 'Interval' })
    i18n.addResources('it', BUNDLE, { 'test.chart.annotation': 'adesso', 'test.chart.axis-x': 'core', 'test.chart.axis-y': 'richieste di modifica', 'test.chart.tooltip': 'Intervallo' })
    recorded.line.length = 0
    recorded.bar.length = 0
  })
  afterEach(async () => {
    cleanup()
    i18n.removeResourceBundle('en', BUNDLE)
    i18n.removeResourceBundle('it', BUNDLE)
    await setLocale('en')
  })

  const line = {
    annotations: [{ labels: [{ text: 'now', textKey: 'test.chart.annotation' }], type: 'lineX', x: 'a' }],
    axis: { x: { title: 'cores', titleKey: 'test.chart.axis-x' }, y: { title: 'cores', titleKey: 'test.chart.axis-x' } },
    data: [{ tip: 'between', x: 'a', y: 1 }],
    tooltipFields: [{ field: 'tip', label: 'Interval', labelKey: 'test.chart.tooltip' }],
    xField: 'x',
    yField: 'y',
  }

  it.each([['it', 'core', 'adesso', 'Intervallo'], ['en', 'cores', 'now', 'Interval']])('LineChart axis title, annotation label and tooltip label under %s', async (locale, axisTitle, annotation, tooltip) => {
    await setLocale(locale as 'en' | 'it')
    state.data = chart('LineChart', line)
    renderIt()
    const props = await lastOf(recorded.line)
    const axis = props.axis as Axis
    expect(axis.x?.title).toBe(axisTitle)
    expect(axis.y?.title).toBe(axisTitle)
    expect(axis.x?.titleKey, 'the key must not reach G2').toBeUndefined()
    const annotations = props.annotations as { labels: { text: string; textKey?: string }[] }[]
    expect(annotations[0].labels[0].text).toBe(annotation)
    expect(annotations[0].labels[0].textKey).toBeUndefined()
    const items = (props.tooltip as Tooltip).items ?? []
    expect(items.map((item) => item(line.data[0])?.name)).toContain(tooltip)
  })

  it.each([['it', 'richieste di modifica'], ['en', 'change requests']])('BarChart axis title under %s', async (locale, title) => {
    await setLocale(locale as 'en' | 'it')
    state.data = chart('BarChart', { axis: { x: { title: 'change requests', titleKey: 'test.chart.axis-y' } }, data: [{ x: 'a', y: 1 }], xField: 'x', yField: 'y' })
    renderIt()
    const props = await lastOf(recorded.bar)
    expect((props.axis as Axis).x?.title).toBe(title)
  })

  it('keeps the literal when the key has no entry', async () => {
    await setLocale('it')
    state.data = chart('BarChart', { axis: { x: { title: 'change requests', titleKey: 'test.chart.absent' } }, data: [{ x: 'a', y: 1 }], xField: 'x', yField: 'y' })
    renderIt()
    expect(((await lastOf(recorded.bar)).axis as Axis).x?.title).toBe('change requests')
  })
})
