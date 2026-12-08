// @vitest-environment jsdom
/**
 * X2: the schema the Form hands its fields has no `<x>Key` keyword left, on BOTH paths (inline `schema` and
 * `stringSchema`). resolveMessageKeys removes each key as it resolves, so a strict JSON Schema validator, which
 * refuses an unknown keyword, never sees one. SchemaForm is replaced by a recorder to read exactly what it was given.
 * The control compiles the RAW schema and must be refused, or this test could not tell a stripped key from none.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import Ajv from 'ajv'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import FormModule from '../../widgets/Form'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown; seen: unknown[] } = vi.hoisted(() => ({ data: undefined, seen: [] }))
vi.mock('../../widgets/Form/SchemaForm', () => ({ SchemaForm: (props: { schema: unknown }) => {
  state.seen.push(props.schema)
  return null
} }))

vi.mock('../../hooks/useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: {
      data: state.data,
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
    widgetId: 'w',
  }),
}))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('../Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../../widgets/Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
  window.HTMLElement.prototype.scrollIntoView = noop
})

registerWidget(FormModule as unknown as WidgetModule<unknown>)

const ENDPOINT = '/call?resource=badges&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=b&namespace=ns'

const form = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Form',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'b', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { actions: {}, resourcesRefs: { items: [] }, widgetData },
  status: { resourcesRefs: { items: [] }, widgetData },
} as unknown as Widget)

const renderIt = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <App>
        <WidgetTransportProvider value={signedInTransport}>
          <WidgetRenderer widgetEndpoint={ENDPOINT} />
        </WidgetTransportProvider>
      </App>
    </MemoryRouter>
  </QueryClientProvider>,
)

const ACTIONS = { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }
const SCHEMA = {
  properties: {
    replicas: { description: 'How many copies run', descriptionKey: 'test.form.replicas.description', title: 'Replicas', titleKey: 'test.form.replicas.title', type: 'integer' },
    unkeyed: { title: 'Plain title', type: 'string' },
  },
  type: 'object',
}
const asString = { actions: ACTIONS, stringSchema: JSON.stringify(SCHEMA), submitActionId: 'submit' }
const asObject = { actions: ACTIONS, schema: SCHEMA, submitActionId: 'submit' }

const strict = () => new Ajv({ strict: true })

describe('the schema a Form passes to its fields carries no <x>Key keyword', () => {
  afterEach(() => {
    cleanup()
    state.seen.length = 0
  })

  it('control: strict ajv refuses the raw schema, so the assertions below can fail', () => {
    expect(() => strict().compile(SCHEMA)).toThrow(/titleKey|descriptionKey|unknown keyword/i)
  })

  it.each([['stringSchema', asString], ['schema', asObject]])('compiles under strict ajv, via %s', async (_name, widgetData) => {
    state.data = form(widgetData)
    renderIt()
    await waitFor(() => expect(state.seen.length, 'the Form never reached SchemaForm').toBeGreaterThan(0))
    const given = state.seen[state.seen.length - 1] as { properties: Record<string, Record<string, unknown>> }
    expect(given.properties.replicas.titleKey).toBeUndefined()
    expect(given.properties.replicas.descriptionKey).toBeUndefined()
    expect(() => strict().compile(given)).not.toThrow()
  })
})
