// @vitest-environment jsdom
/**
 * WidgetRenderer — an OPTIONAL widget's 404 (a Layout effect such as the tenant Theme, absent until
 * an admin first saves one) is silent: nothing drawn, no console error. Every other widget keeps
 * today's 404 card. The control cases below prove the test can tell the two apart.
 *
 * (Header and mock strategy copied from WidgetRenderer.errorStates.test.tsx.)
 *
 * WidgetRenderer — error-state routing tests.
 *
 * Verifies that WidgetRenderer routes to the correct calm/alarming state based on
 * the `timedOut` flag and `error` produced by useWidgetQuery:
 *
 *   - timeout (timedOut=true)  → WidgetTimeout  (calm "still loading", info status)
 *   - hard error (timedOut=false, error!=null) → WidgetError (red cross, error status)
 *   - loading (isPending=true) → skeleton (no error/timeout components)
 *
 * The distinction matters for UX trust: a slow snowplow resolve looks like a failure
 * with the old alarm-on-every-error approach. `isTimeoutError` (WidgetStates) + the
 * `timedOut` flag in useWidgetQuery together route the two cases to different UI.
 *
 * Mock strategy: vi.mock('../../hooks/useWidgetQuery') returns a fully controllable
 * state via a module-level `__setState` helper (the same pattern as
 * WidgetRenderer.formStability.test.tsx) so we can set `timedOut`, `error`, and
 * `data` independently without touching the network.
 */
import { fireEvent, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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
  const optionsSeen: Array<{ optional?: boolean } | undefined> = []
  let state: MockState = { error: null, isPending: true, timedOut: false }
  const listeners = new Set<() => void>()
  const subscribe = (listener: () => void) => {
    listeners.add(listener)
    return () => { listeners.delete(listener) }
  }
  return {
    __optionsSeen: optionsSeen,
    __refetch: refetchSpy,
    __setState: (partial: Partial<MockState>) => {
      state = { ...state, ...partial }
      listeners.forEach((listener) => { listener() })
    },
    useWidgetQuery: (_endpoint: string, options?: { optional?: boolean }) => {
      optionsSeen.push(options)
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

const refetchSpy = async () => {
  const module = await import('../../hooks/useWidgetQuery')
  return (module as unknown as { __refetch: { mock: { calls: unknown[] }; mockClear: () => void } }).__refetch
}

const setState = async (partial: Partial<MockState>) => {
  const module = await import('../../hooks/useWidgetQuery')
  ;(module as unknown as { __setState: (p: Partial<MockState>) => void }).__setState(partial)
}

const ENDPOINT =
  '/call?resource=statistics&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=test-stat&namespace=test-ns'

const renderWidget = (optional?: boolean) =>
  render(
    <MemoryRouter>
      <App>
        <WidgetRenderer optional={optional} widgetEndpoint={ENDPOINT} />
      </App>
    </MemoryRouter>,
  )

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
  await setState({ error: null, isPending: true, timedOut: false })
})

afterEach(() => {
  document.body.innerHTML = ''
})

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

const notFound = () => Object.assign(new Error('Widget fetch failed: 404 Not Found'), { status: 404 })

describe('WidgetRenderer — optional', () => {
  it('draws nothing and logs nothing for an optional widget that answers 404', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await setState({ error: notFound(), isPending: false })
    const { container, queryByTestId } = renderWidget(true)

    // antd's App wrapper is the only element left: the widget drew nothing inside it.
    expect(container.querySelector('.ant-app')?.innerHTML).toBe('')
    expect(queryByTestId('widget-notfound')).toBeNull()
    expect(consoleError).not.toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('asks the query for optional handling, so the 404 is not retried', async () => {
    await setState({ error: notFound(), isPending: false })
    renderWidget(true)
    const module = await import('../../hooks/useWidgetQuery')
    const seen = (module as unknown as { __optionsSeen: Array<{ optional?: boolean } | undefined> }).__optionsSeen
    expect(seen.at(-1)).toEqual({ optional: true })
  })

  it('CONTROL: the same 404 on a widget that is not optional is still the Not found card, and is logged', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await setState({ error: notFound(), isPending: false })
    const { queryByTestId } = renderWidget()

    expect(queryByTestId('widget-notfound')).not.toBeNull()
    expect(consoleError).toHaveBeenCalled()
    consoleError.mockRestore()
  })

  it('CONTROL: an optional widget that fails any other way (500) still shows its error', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    await setState({ error: Object.assign(new Error('boom'), { status: 500 }), isPending: false })
    const { queryByTestId } = renderWidget(true)

    expect(queryByTestId('widget-error')).not.toBeNull()
    consoleError.mockRestore()
  })
})
