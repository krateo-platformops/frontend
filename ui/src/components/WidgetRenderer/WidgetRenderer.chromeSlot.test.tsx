// @vitest-environment jsdom
/**
 * A widget that fails in a small chrome slot (the sider's brand header, the header's context slot, a
 * Layout's header or footer) shows ONE line inside the slot, not the full failure card (audit #49,
 * #69): the card is taller than the slot, was painted over the sidebar and repeated once per slot.
 * Same mock strategy as WidgetRenderer.errorStates.test.tsx.
 */
import { render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { ChromeSlotProvider } from '../../context/ChromeSlotContext'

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

const renderWidget = (inChromeSlot: boolean) => {
  const renderer = <WidgetRenderer widgetEndpoint={ENDPOINT} />
  return render(
    <MemoryRouter>
      <App>
        {inChromeSlot ? <ChromeSlotProvider>{renderer}</ChromeSlotProvider> : renderer}
      </App>
    </MemoryRouter>,
  )
}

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

const unavailable = Object.assign(new Error('Widget fetch failed: 503 Service Unavailable'), { status: 503 })

describe('WidgetRenderer in a chrome slot', () => {
  it('shows one line, with no card, no Retry and no heading, for a 503', async () => {
    await setState({ error: unavailable, isPending: false, timedOut: true })
    const { getAllByTestId, queryByRole, queryByTestId } = renderWidget(true)

    expect(getAllByTestId('widget-slot-notice')).toHaveLength(1)
    expect(queryByTestId('widget-timeout')).toBeNull()
    expect(queryByRole('button')).toBeNull()
    expect(queryByRole('heading')).toBeNull()
  })

  it('says what failed in the backend\'s own words when it sent any (X3)', async () => {
    await setState({ error: Object.assign(unavailable, { detail: 'the compositions cache is warming up' }), isPending: false, timedOut: true })
    const { getByTestId } = renderWidget(true)

    expect(getByTestId('widget-slot-notice').textContent).toBe('the compositions cache is warming up')
  })

  it('names the kind of failure when the backend sent no words', async () => {
    await setState({ error: new Error('boom'), isPending: false, timedOut: false })
    const { getByTestId } = renderWidget(true)

    expect(getByTestId('widget-slot-notice').getAttribute('data-slot-failure')).toBe('error')
    expect(getByTestId('widget-slot-notice').textContent).toBe('This part of the page could not be loaded.')
  })

  it('classifies a denial and a missing dependency, which a retry cannot fix', async () => {
    await setState({ error: Object.assign(new Error('no'), { status: 403 }), isPending: false, timedOut: false })
    const forbidden = renderWidget(true)
    expect(forbidden.getByTestId('widget-slot-notice').getAttribute('data-slot-failure')).toBe('forbidden')
    forbidden.unmount()

    await setState({ error: Object.assign(new Error('no'), { status: 424 }), isPending: false, timedOut: false })
    expect(renderWidget(true).getByTestId('widget-slot-notice').getAttribute('data-slot-failure')).toBe('dependency')
  })
})

describe('WidgetRenderer in the page body', () => {
  it('keeps the full card and its one Retry', async () => {
    await setState({ error: unavailable, isPending: false, timedOut: true })
    const { getAllByRole, queryByTestId } = renderWidget(false)

    expect(queryByTestId('widget-timeout')).not.toBeNull()
    expect(queryByTestId('widget-slot-notice')).toBeNull()
    expect(getAllByRole('button')).toHaveLength(1)
  })

  it('puts the backend\'s own words in the timeout card (X3)', async () => {
    await setState({ error: Object.assign(unavailable, { detail: 'the compositions cache is warming up' }), isPending: false, timedOut: true })
    const { getByTestId } = renderWidget(false)

    expect(getByTestId('widget-timeout').textContent).toContain('the compositions cache is warming up')
  })
})
