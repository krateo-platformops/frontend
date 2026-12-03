// @vitest-environment jsdom
/**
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

const END = '2026-12-02T12:00:00Z'

const WIDGET: Widget = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'TimeProbe',
  metadata: { annotations: {}, creationTimestamp: '2026-01-01T00:00:00Z', generation: 1, name: 'probe', namespace: 'ns', resourceVersion: '1', uid: 'uid-probe' },
  spec: {} as never,
  status: {
    actions: {},
    resourcesRefs: { items: [] },
    widgetData: {
      items: [{ resourceRefId: 'open', showUntil: END }, { resourceRefId: 'ended', showFrom: END }, { resourceRefId: 'always' }],
      label: `{until:${END}|plan: trial}{from:${END}|Trial ended}`,
      note: 'untouched',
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

const seen: unknown[] = []

const Probe = ({ widgetData }: WidgetProps<{ items: { resourceRefId: string }[]; label: string; note: string }>) => {
  seen.push(widgetData)
  return <p data-testid='probe'>{`${widgetData.label} | ${widgetData.items.map(({ resourceRefId }) => resourceRefId).join(',')} | ${widgetData.note}`}</p>
}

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
  seen.length = 0
  vi.useFakeTimers({ now: Date.parse('2026-12-02T11:59:58Z') })
})
afterEach(() => {
  cleanup()
  resetClockForTests()
  vi.useRealTimers()
})

describe('WidgetRenderer time switches', () => {
  it('hands the widget the data as it is NOW: the server wrote both sides of the instant', () => {
    const { getByTestId } = renderProbe()
    expect(getByTestId('probe').textContent).toBe('plan: trial | open,always | untouched')
  })

  it('writes it again at the instant, with the page left open, and not before', () => {
    const { getByTestId } = renderProbe()
    act(() => { vi.advanceTimersByTime(1999) })
    expect(getByTestId('probe').textContent).toBe('plan: trial | open,always | untouched')
    act(() => { vi.advanceTimersByTime(1) })
    expect(getByTestId('probe').textContent).toBe('Trial ended | ended,always | untouched')
  })

  it('draws it ended when the page is opened after the instant, from the same cached data', () => {
    vi.setSystemTime(Date.parse('2026-12-03T00:00:00Z'))
    const { getByTestId } = renderProbe()
    expect(getByTestId('probe').textContent).toBe('Trial ended | ended,always | untouched')
  })

  it('leaves no timer behind once the last instant has passed', () => {
    renderProbe()
    act(() => { vi.advanceTimersByTime(5000) })
    expect(vi.getTimerCount()).toBe(0)
  })
})
