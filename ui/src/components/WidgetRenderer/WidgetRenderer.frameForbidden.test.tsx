// @vitest-environment jsdom
/**
 * WidgetRenderer `frame`: a 403 on the app's own frame (the INIT layout, Shell) is the page that says the portal is not open to the account,
 * with Sign out. A 403 on a widget is as before (WidgetForbidden), a 401 is as before, and a 403 on a frame read that is not marked `frame` is too.
 */
import { render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { beforeAll, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from './WidgetRenderer'

// ---------------------------------------------------------------------------
// Controllable useWidgetQuery mock
// ---------------------------------------------------------------------------

type MockState = {
  error: unknown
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
  let state: MockState = { error: null, isPending: true, timedOut: false }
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
          data: undefined,
          dataUpdatedAt: 0,
          error: snap.error,
          fetchNextPage: () => Promise.resolve(),
          hasNextPage: false,
          isFetching: false,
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

const renderFrame = (frame: boolean) =>
  render(
    <MemoryRouter initialEntries={['/']}>
      <App>
        <WidgetRenderer frame={frame} widgetEndpoint={ENDPOINT} />
      </App>
    </MemoryRouter>,
  )

describe('WidgetRenderer frame', () => {
  it('a 403 on the frame is the page with Sign out', async () => {
    await setState({ error: Object.assign(new Error('Widget fetch failed: 403 Forbidden'), { status: 403 }), isPending: false })
    const { getByRole, queryByTestId } = renderFrame(true)
    expect(queryByTestId('frame-forbidden')).not.toBeNull()
    expect(queryByTestId('widget-forbidden')).toBeNull()
    expect(getByRole('button', { name: 'Sign out' })).toBeTruthy()
  })

  it('a 403 on a widget (not the frame) is unchanged: the card, no page', async () => {
    await setState({ error: Object.assign(new Error('Widget fetch failed: 403 Forbidden'), { status: 403 }), isPending: false })
    const { queryByTestId } = renderFrame(false)
    expect(queryByTestId('widget-forbidden')).not.toBeNull()
    expect(queryByTestId('frame-forbidden')).toBeNull()
  })

  it('a 401 on the frame is not this page: the sign-in path is as it was', async () => {
    await setState({ error: Object.assign(new Error('Widget fetch failed: 401 Unauthorized'), { status: 401 }), isPending: false })
    const { queryByTestId } = renderFrame(true)
    expect(queryByTestId('frame-forbidden')).toBeNull()
  })

  it('a 404 on the frame is as for any widget, not this page', async () => {
    await setState({ error: Object.assign(new Error('Widget fetch failed: 404 Not Found'), { status: 404 }), isPending: false })
    const { queryByTestId } = renderFrame(true)
    expect(queryByTestId('frame-forbidden')).toBeNull()
  })

  it('another failure on the frame is as for any widget (a 500 is the error card)', async () => {
    await setState({ error: Object.assign(new Error('Widget fetch failed: 500'), { status: 500 }), isPending: false })
    const { queryByTestId } = renderFrame(true)
    expect(queryByTestId('frame-forbidden')).toBeNull()
    expect(queryByTestId('widget-error')).not.toBeNull()
  })
})
