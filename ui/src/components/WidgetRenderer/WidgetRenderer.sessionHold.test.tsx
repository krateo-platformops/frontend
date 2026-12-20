// @vitest-environment jsdom
/**
 * WidgetRenderer: while a session resume is pending, a 401 holds the widget on its loading state (or its
 * last good data); a 403 never does; once the resume settles the widget re-reads.
 */
import { act, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { WidgetTransportProvider, type WidgetTransport } from '../../transport/widgetTransport'

import WidgetRenderer from './WidgetRenderer'

// ---------------------------------------------------------------------------
// Controllable useWidgetQuery mock
// ---------------------------------------------------------------------------

type MockState = {
  data: unknown
  error: unknown
  isFetching: boolean
  isPending: boolean
  timedOut: boolean
}

vi.mock('../../hooks/useWidgetQuery', async () => {
  const { useSyncExternalStore } = await import('react')
  // `vi` is imported at module top, but vi.mock factories are hoisted above imports, so the
  // top-level binding is not initialised yet in here -- re-import it inside the factory.
  const { vi: vitestApi } = await import('vitest')
  // One stable spy instance, so a test can assert HOW MANY times the widget refetched rather
  // than merely that a button exists.
  const refetchSpy = vitestApi.fn(() => Promise.resolve())
  let state: MockState = { data: undefined, error: null, isFetching: false, isPending: true, timedOut: false }
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  return {
    __refetch: refetchSpy,
    __setState: (partial: Partial<MockState>) => {
      state = { ...state, ...partial }
      listeners.forEach((listener) => { listener() })
    },
    useWidgetQuery: () => {
      const snap = useSyncExternalStore(subscribe, () => state)
      return {
        isFetchingResourcesRefs: false,
        queryResult: {
          data: snap.data,
          dataUpdatedAt: 0,
          error: snap.error,
          fetchNextPage: () => Promise.resolve(),
          hasNextPage: false,
          isFetching: snap.isFetching,
          isFetchingNextPage: false,
          isLoading: snap.isPending,
          isPending: snap.isPending,
          isStale: false,
          refetch: refetchSpy,
        },
        serverPagination: undefined,
        timedOut: snap.timedOut,
        widgetId: 'test-widget-id',
      }
    },
  }
})

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: {
      api: {
        SNOWPLOW_API_BASE_URL: 'http://snowplow.test',
        WIDGET_LIVE_REFRESH_ENABLED: false,
      },
    },
    isLoading: false,
    refetch: () => Promise.resolve(),
  }),
}))

vi.mock('../../widgets/registry', () => ({
  getWidgetModule: () => ({ component: () => <p>last good data</p> }),
}))

vi.mock('../FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ isWidgetFilteredByProps: () => false }),
}))

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

const setState = async (partial: Partial<MockState>) => {
  const module = await import('../../hooks/useWidgetQuery')
  ;(module as unknown as { __setState: (p: Partial<MockState>) => void }).__setState(partial)
}

const ENDPOINT =
  '/call?resource=statistics&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=test-stat&namespace=test-ns'

let resumePending = false
const transport = {
  fetch: () => Promise.reject(new Error('unused')),
  identity: 'signed-in',
  live: false,
  onUnauthorized: () => undefined,
  session: { getAccessToken: () => '', isResumePending: () => resumePending, resume: () => Promise.resolve('resumed'), signInAgain: () => undefined, subscribeSse: () => () => undefined },
  writes: true,
} as unknown as WidgetTransport

const renderWidget = () =>
  render(
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={transport}>
          <WidgetRenderer widgetEndpoint={ENDPOINT} />
        </WidgetTransportProvider>
      </App>
    </MemoryRouter>,
  )

const failed = (status: number) => Object.assign(new Error(`Widget fetch failed: ${status}`), { status })
const GOOD = { apiVersion: 'widgets.templates.krateo.io/v1beta1', kind: 'Paragraph', metadata: { name: 'p', namespace: 'ns', uid: 'u' }, status: { widgetData: { text: 'last good data' } } }

beforeAll(() => {
  // antd + jsdom compatibility shims
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({
      addEventListener: noop,
      addListener: noop,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: noop,
      removeListener: noop,
    }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})

beforeEach(async () => {
  await setState({ data: undefined, error: null, isFetching: false, isPending: true, timedOut: false })
})

afterEach(() => {
  document.body.innerHTML = ''
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

describe('WidgetRenderer: a 401 owned by a pending session resume holds', () => {
  beforeEach(() => { resumePending = false })

  it('holds on the loading state while the resume is pending, with no error card', async () => {
    resumePending = true
    await setState({ error: failed(401), isPending: false })
    const { container, queryByTestId } = renderWidget()
    expect(queryByTestId('widget-error')).toBeNull()
    expect(container.querySelector('[data-widget-renderer]')).not.toBeNull()
  })

  it('keeps the last good data on screen when a background refetch 401s', async () => {
    resumePending = true
    await setState({ data: GOOD, error: failed(401), isPending: false })
    const { queryByTestId, queryByText } = renderWidget()
    expect(queryByTestId('widget-error')).toBeNull()
    expect(queryByText('last good data')).not.toBeNull()
  })

  it('stays held across the re-read after the resume settled (no flash of the error card)', async () => {
    resumePending = false
    await setState({ error: failed(401), isFetching: true, isPending: false })
    const { queryByTestId } = renderWidget()
    expect(queryByTestId('widget-error')).toBeNull()
  })

  it('holds a 401 snowplow answered in the body (a Status on a 200) the same way', async () => {
    resumePending = true
    await setState({ data: { code: 401, kind: 'Status', message: 'token is expired', status: 'Failure' }, isPending: false })
    const { queryByTestId } = renderWidget()
    expect(queryByTestId('widget-error')).toBeNull()
  })

  it('never holds a 403: it stays a permanent answer with its reason', async () => {
    resumePending = true
    await setState({ error: failed(403), isPending: false })
    const { queryByTestId } = renderWidget()
    expect(queryByTestId('widget-forbidden')).not.toBeNull()
  })

  it('shows the error when no resume is pending and nothing is re-reading (resume ended, nothing owns the 401)', async () => {
    resumePending = false
    await setState({ error: failed(401), isPending: false })
    const { queryByTestId } = renderWidget()
    expect(queryByTestId('widget-error')).not.toBeNull()
  })

  it('shows the error again once the resume settles and the widget is not re-reading', async () => {
    resumePending = true
    await setState({ error: failed(401), isPending: false })
    const { queryByTestId } = renderWidget()
    expect(queryByTestId('widget-error')).toBeNull()
    resumePending = false
    await act(async () => { await setState({ timedOut: false }) })
    expect(queryByTestId('widget-error')).not.toBeNull()
  })

  it('a public page (no session) never holds: it shows the failure as before', async () => {
    resumePending = true
    await setState({ error: failed(401), isPending: false })
    const { queryByTestId } = render(
      <MemoryRouter><App><WidgetRenderer widgetEndpoint={ENDPOINT} /></App></MemoryRouter>,
    )
    expect(queryByTestId('widget-error')).not.toBeNull()
  })
})
