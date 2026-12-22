// @vitest-environment jsdom

/**
 * `skeleton: false` on a container's item: until the item's own answer is there NOTHING is drawn for it (no skeleton), so an item that is usually
 * hidden does not flash a placeholder and vanish. Only the waiting is quiet: a failed read is still shown (an error never disappears silently), and an
 * item with no `skeleton` (or true) shows the skeleton as before. `hidden` on Row and Flex draws nothing, like Card's.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import FlexModule from '../../widgets/Flex'
import { registerWidget } from '../../widgets/registry'
import RowModule from '../../widgets/Row'
import type { WidgetModule } from '../../widgets/widget-module'
import RefChild from '../RefChild'

import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown; error: unknown; pending: boolean } = vi.hoisted(() => ({ data: undefined, error: null, pending: false }))

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: { data: state.data, dataUpdatedAt: 1, error: state.error, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: state.pending, isPending: state.pending, isStale: false, refetch: () => Promise.resolve() },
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

registerWidget(FlexModule as unknown as WidgetModule<unknown>)
registerWidget(RowModule as unknown as WidgetModule<unknown>)

afterEach(() => {
  cleanup()
  state.data = undefined
  state.error = null
  state.pending = false
})

const flex = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'f', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { actions: {}, resourcesRefs: { items: [] }, widgetData },
  status: { resourcesRefs: { items: [] }, widgetData },
} as unknown as Widget)

const drawn = (container: HTMLElement) => container.querySelector('.ant-app')?.innerHTML ?? ''

const shell = (node: React.ReactNode) => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: [] })}>{node}</WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>,
)

const ENDPOINT = '/call?resource=flexes&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=f&namespace=ns'
const item = (skeleton?: boolean) => (
  <RefChild resourceRefId='c' resourcesRefs={{ items: [{ id: 'c', path: ENDPOINT }] } as never} skeleton={skeleton} />
)

describe('skeleton: false on an item', () => {
  it('while waiting, draws nothing; with no flag or true, the skeleton', () => {
    state.pending = true
    expect(drawn(shell(item(false)).container)).toBe('')
    cleanup()
    expect(shell(item()).container.querySelector('.ant-skeleton')).not.toBeNull()
    cleanup()
    expect(shell(item(true)).container.querySelector('.ant-skeleton')).not.toBeNull()
  })

  it('a FAILED read is still shown, even with skeleton false', () => {
    state.error = Object.assign(new Error('boom'), { status: 500 })
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { container } = shell(item(false))
    expect(container.textContent).not.toBe('')
    expect(container.querySelector('.ant-skeleton')).toBeNull()
  })

  it('once the answer is there the item is drawn', () => {
    state.data = flex({ allowedResources: ['paragraphs'], items: [{ resourceRefId: 'x' }], role: 'status' })
    expect(drawn(shell(item(false)).container)).not.toBe('')
  })
})

describe('hidden on a Flex and on a Row', () => {
  it.each(['Flex', 'Row'])('%s with hidden true draws nothing', (kind) => {
    const widget = flex({ allowedResources: [], hidden: true, items: [{ resourceRefId: 'x' }], role: 'status' })
    ;(widget as unknown as { kind: string }).kind = kind
    state.data = widget
    expect(drawn(shell(<WidgetRenderer widgetEndpoint={ENDPOINT} />).container)).toBe('')
  })

  it('CONTROL: the same Flex with hidden false is drawn', () => {
    state.data = flex({ allowedResources: [], hidden: false, items: [{ resourceRefId: 'x' }], role: 'status' })
    expect(drawn(shell(<WidgetRenderer widgetEndpoint={ENDPOINT} />).container)).not.toBe('')
  })
})
