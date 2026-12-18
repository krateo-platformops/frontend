// @vitest-environment jsdom
/**
 * WidgetRenderer — a `{count:today:…}` token handed to a catalog message as a PARAM. It must reach the message
 * as a number (a plural reads it), resolved from the page's clock, and be written again when the day turns.
 *
 * Before the fix the token reached ICU as a string: `{today, plural, …}` printed "NaN".
 *
 * (Same harness as WidgetRenderer.timeSwitches.test.tsx, whose header follows.)
 * WidgetRenderer — a widget's time switches are written for the page's clock, and written again at the
 * instant one changes (utils/timeSwitch, hooks/useTimeSwitches). The data the query hands over is what the
 * server (or a cache) wrote an hour ago; what the widget draws is right NOW, and flips with the page open.
 *
 * A stand-in widget kind draws its widgetData as it received it, so what is asserted is the data the real
 * widgets would be given.
 */
import { act, cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type { Widget, WidgetProps } from '../../types/Widget'
import { resetClockForTests } from '../../utils/clock'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const DAY = ['2026-12-02T08:00:00Z', '2026-12-02T09:00:00Z']
const OTHER_DAY = '2026-12-01T09:00:00Z'
const TOKEN = `{count:today:${[...DAY, OTHER_DAY].join(',')}}`

const WIDGET: Widget = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'TimeProbe',
  metadata: { annotations: {}, creationTimestamp: '2026-01-01T00:00:00Z', generation: 1, name: 'probe', namespace: 'ns', resourceVersion: '1', uid: 'uid-probe' },
  spec: {} as never,
  status: {
    actions: {},
    resourcesRefs: { items: [] },
    // The real catalog message `{today, plural, …}{hasPr, select, …}`; `today` is the browser's token, as the chart sends it.
    widgetData: { label: 'fallback', labelKey: 'app.dashboard.needs.reviews-detail', labelParams: { hasPr: 'no', today: TOKEN } },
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

const Probe = ({ widgetData }: WidgetProps<{ label: string }>) => <p data-testid='probe'>{widgetData.label}</p>

registerWidget({ component: Probe, kind: 'TimeProbe' } as unknown as WidgetModule)

const renderProbe = () => render(
  <MemoryRouter>
    <App>
      <WidgetRenderer widgetEndpoint='/call?resource=timeprobes&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=probe&namespace=ns' />
    </App>
  </MemoryRouter>,
)

beforeEach(() => {
  resetClockForTests()
  vi.useFakeTimers({ now: Date.parse('2026-12-02T11:59:58Z') })
})
afterEach(() => {
  cleanup()
  resetClockForTests()
  vi.useRealTimers()
})

describe('WidgetRenderer: a time token as a catalog param', () => {
  it('reaches a plural as the number it counts', () => {
    const { getByTestId } = renderProbe()
    expect(getByTestId('probe').textContent).toBe('2 new today')
  })

  it('counts again when the day turns, with the page left open', () => {
    const { getByTestId } = renderProbe()
    expect(getByTestId('probe').textContent).toBe('2 new today')
    act(() => {
      vi.setSystemTime(Date.parse('2026-12-03T00:00:01Z'))
      vi.advanceTimersByTime(24 * 3_600_000)
    })
    expect(getByTestId('probe').textContent).toBe('0 new today')
  })
})
