// @vitest-environment jsdom
/**
 * A widget with no page around it, whose answer says it may be out of date (hooks/widgetRequest `saysMayBeOld`): it is drawn with that
 * answer and a warning under it. Any other answer draws no warning. Through the real renderer and the real Paragraph.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import ParagraphModule from '../../widgets/Paragraph'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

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

afterEach(cleanup)

const paragraph = (mayBeOld?: boolean): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Paragraph',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'last-backup', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { widgetData: { text: 'Last backup 08:00' } },
  status: { widgetData: { text: 'Last backup 08:00' } },
  ...(mayBeOld ? { mayBeOld } : {}),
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

describe('a widget on its own', () => {
  it('shows an answer that may be out of date, and says so at once', () => {
    state.data = paragraph(true)
    renderIt()
    expect(screen.getByText('Last backup 08:00')).not.toBeNull()
    expect(screen.getByText('This part may be out of date')).not.toBeNull()
  })

  it('says nothing of the kind for any other answer', () => {
    state.data = paragraph()
    renderIt()

    expect(screen.queryByText('This part may be out of date')).toBeNull()
  })
})
