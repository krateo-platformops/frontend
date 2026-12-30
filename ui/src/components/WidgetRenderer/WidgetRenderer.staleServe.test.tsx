// @vitest-environment jsdom
/**
 * A widget whose answer snowplow kept serving marked `stale` (frontend#1525): once it has stood STALE_SERVE_GRACE_MS, the widget is
 * drawn with what it read before and a warning under it that it may be out of date. A fresh answer draws no warning.
 * Through the real renderer and the real Paragraph.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import ParagraphModule from '../../widgets/Paragraph'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import { STALE_SERVE_GRACE_MS } from './StaleServeNote'
import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: { data: state.data, dataUpdatedAt: 1, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: false, isPending: false, isStale: false, refetch: () => Promise.resolve() },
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
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))

registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)

beforeEach(() => { vi.useFakeTimers() })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const paragraph = (staleServe?: boolean): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Paragraph',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'last-backup', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { widgetData: { text: 'Last backup 08:00' } },
  status: { widgetData: { text: 'Last backup 08:00' } },
  ...(staleServe ? { staleServe } : {}),
} as unknown as Widget)

const renderIt = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>
          <WidgetRenderer widgetEndpoint='/call?resource=paragraphs&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=last-backup&namespace=ns' />
        </WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>,
)

describe('a widget served stale', () => {
  it('keeps what it read, and says it may be out of date once the answer has stood the grace', () => {
    state.data = paragraph(true)
    renderIt()
    expect(screen.getByText('Last backup 08:00')).not.toBeNull()
    expect(screen.queryByText('This part may be out of date')).toBeNull()

    act(() => { vi.advanceTimersByTime(STALE_SERVE_GRACE_MS) })

    expect(screen.getByText('Last backup 08:00')).not.toBeNull()
    expect(screen.getByText('This part may be out of date')).not.toBeNull()
  })

  it('a fresh answer says nothing of the kind', () => {
    state.data = paragraph()
    renderIt()
    act(() => { vi.advanceTimersByTime(STALE_SERVE_GRACE_MS) })

    expect(screen.queryByText('This part may be out of date')).toBeNull()
  })
})
