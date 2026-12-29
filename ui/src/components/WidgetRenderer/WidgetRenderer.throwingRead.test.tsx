// @vitest-environment jsdom
/**
 * A widget that throws before it draws (in its read, or in what is prepared from the answer) shows the error in its own place.
 * Its parent and its siblings stay.
 */
import { render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import WidgetErrorBoundary from '../WidgetStates/WidgetErrorBoundary'

import WidgetRenderer from './WidgetRenderer'

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: (endpoint: string) => {
    if (endpoint.includes('name=faulty')) { throw new TypeError('the answer is not what it should be') }
    return { isFetchingResourcesRefs: false, queryResult: { isPending: true }, serverPagination: undefined, timedOut: false, widgetId: 'x' }
  },
}))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))

vi.mock('../FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ isWidgetFilteredByProps: () => false }),
}))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

const endpoint = (name: string) => `/call?resource=buttons&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=${name}&namespace=y`

describe('WidgetRenderer: a widget that throws before it draws', () => {
  it('shows the error in its own place and leaves the parent and the sibling', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { container, getByText } = render(
      <MemoryRouter>
        <App>
          <WidgetErrorBoundary widgetId='parent'>
            <WidgetRenderer widgetEndpoint={endpoint('faulty')} />
            <p>the sibling</p>
          </WidgetErrorBoundary>
        </App>
      </MemoryRouter>,
    )
    expect(getByText('the sibling')).toBeTruthy()
    expect(container.textContent?.match(/Error while rendering widget/g)).toHaveLength(1)
  })
})
