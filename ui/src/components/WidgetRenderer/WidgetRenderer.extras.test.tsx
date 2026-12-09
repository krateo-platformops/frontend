// @vitest-environment jsdom
/**
 * A widget's own `extras` prop (a drawer or modal a row action opened) reaches ITS read:
 * `useWidgetQuery(widgetEndpoint, { extras })`. Without the prop the options carry none.
 */
import { render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from './WidgetRenderer'

const calls = vi.hoisted(() => [] as Array<{ endpoint: string; options: { extras?: unknown } }>)

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: (endpoint: string, options: { extras?: unknown }) => {
    calls.push({ endpoint, options })
    return {
      isFetchingResourcesRefs: false,
      queryResult: { data: undefined, dataUpdatedAt: 0, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: true, isPending: true, isStale: false, refetch: () => Promise.resolve() },
      serverPagination: undefined,
      timedOut: false,
      widgetId: 'w',
    }
  },
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

const ENDPOINT = '/call?resource=forms&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=fix-tag&namespace=ns'
const renderWidget = (extras?: Record<string, unknown>) => render(<MemoryRouter><App><WidgetRenderer extras={extras} widgetEndpoint={ENDPOINT} /></App></MemoryRouter>)

describe('WidgetRenderer extras', () => {
  it('passes its extras to its own read', () => {
    calls.length = 0
    renderWidget({ violationId: 'v-1' })
    expect(calls[0].endpoint).toBe(ENDPOINT)
    expect(calls[0].options.extras).toEqual({ violationId: 'v-1' })
  })
  it('without the prop, its read carries none', () => {
    calls.length = 0
    renderWidget()
    expect(calls[0].options.extras).toBeUndefined()
  })
})
