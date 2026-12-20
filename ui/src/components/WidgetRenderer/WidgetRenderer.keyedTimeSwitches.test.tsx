// @vitest-environment jsdom
/**
 * WidgetRenderer — a time switch written by a CATALOG MESSAGE. The trial strip's title is the key
 * `app.dashboard.trial.title` with the instant as its param: the message itself is
 * `{until:<end>|Trial ends {ago:<end>}}{from:<end>|Your trial has ended}`. That text exists only once the key
 * has resolved, so the switches written before the keys never saw it.
 *
 * Before the fix the widget was handed the message as written, braces and all, in every language.
 *
 * (Same harness as WidgetRenderer.timeSwitches.test.tsx: a stand-in widget kind draws its widgetData as it
 * received it, so what is asserted is the data the real widgets would be given.)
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

const END = '2026-12-02T12:00:00Z'
// What the chart sends beside the key: the same sentence as a literal, for a frontend that lacks the key.
const LITERAL = `{until:${END}|Trial ends {ago:${END}}}{from:${END}|Your trial has ended}`

const WIDGET: Widget = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'TimeProbe',
  metadata: { annotations: {}, creationTimestamp: '2026-01-01T00:00:00Z', generation: 1, name: 'probe', namespace: 'ns', resourceVersion: '1', uid: 'uid-probe' },
  spec: {} as never,
  status: {
    actions: {},
    resourcesRefs: { items: [] },
    // The real catalog messages; `count` is a second keyed text with no switch, beside one that has it.
    widgetData: { label: LITERAL, labelKey: 'app.dashboard.trial.title', labelParams: { end: END }, note: 'fallback', noteKey: 'app.dashboard.needs.reviews-detail', noteParams: { hasPr: 'no', today: `{count:today:2026-12-02T08:00:00Z,2026-12-01T09:00:00Z}` } },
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

const Probe = ({ widgetData }: WidgetProps<{ label: string; note: string }>) => <p data-testid='probe'>{widgetData.label} | {widgetData.note}</p>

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

describe('WidgetRenderer: a time switch written by a catalog message', () => {
  it('is decided for the page\'s clock, and the time token inside it is left for the widget to draw', () => {
    const { getByTestId } = renderProbe()
    expect(getByTestId('probe').textContent).toBe(`Trial ends {ago:${END}} | 1 new today`)
  })

  it('is decided again at the instant, with the page left open, and not before', () => {
    const { getByTestId } = renderProbe()
    act(() => { vi.advanceTimersByTime(1999) })
    expect(getByTestId('probe').textContent).toBe(`Trial ends {ago:${END}} | 1 new today`)
    act(() => { vi.advanceTimersByTime(1) })
    expect(getByTestId('probe').textContent).toBe('Your trial has ended | 1 new today')
  })

  it('is drawn ended when the page is opened after the instant', () => {
    vi.setSystemTime(Date.parse('2026-12-02T12:00:05Z'))
    const { getByTestId } = renderProbe()
    expect(getByTestId('probe').textContent).toBe('Your trial has ended | 1 new today')
  })

  it('leaves no timer behind once the instant has passed', () => {
    // Without the day count, whose own timer always waits for the next midnight.
    const { status } = WIDGET
    if (typeof status !== 'object') { throw new Error('the probe widget has a status') }
    const whole = status.widgetData
    status.widgetData = { label: LITERAL, labelKey: 'app.dashboard.trial.title', labelParams: { end: END } }
    try {
      const { getByTestId } = renderProbe()
      expect(vi.getTimerCount()).toBeGreaterThan(0)
      act(() => { vi.advanceTimersByTime(5000) })
      expect(getByTestId('probe').textContent).toBe('Your trial has ended | ')
      expect(vi.getTimerCount()).toBe(0)
    } finally {
      status.widgetData = whole
    }
  })
})
