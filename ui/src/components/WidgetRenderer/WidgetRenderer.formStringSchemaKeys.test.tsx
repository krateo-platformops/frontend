// @vitest-environment jsdom
/**
 * X2: a Form whose schema is carried as `stringSchema` (a JSON STRING, which WidgetRenderer's tree walk cannot
 * see into) names its on-screen text by `titleKey` / `descriptionKey` all the same. The Form resolves the keys
 * once after JSON.parse, and re-resolves when the language changes. The inline `schema` object is covered
 * beside it, since the same switch has to move both. Test-only catalog entries are added at runtime.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n } from '../../i18n'
import { setLocale } from '../../i18n/locale'
import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import FormModule from '../../widgets/Form'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))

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

const BUNDLE = 'translation'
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

const addCatalog = () => {
  i18n.addResources('en', BUNDLE, { 'test.form.replicas.description': 'How many copies run', 'test.form.replicas.title': 'Replicas' })
  i18n.addResources('it', BUNDLE, { 'test.form.replicas.description': 'Quante copie girano', 'test.form.replicas.title': 'Repliche' })
}
const dropCatalog = async () => {
  i18n.removeResourceBundle('en', BUNDLE)
  i18n.removeResourceBundle('it', BUNDLE)
  await setLocale('en')
}

describe('a Form\'s stringSchema titles and descriptions follow the person\'s language', () => {
  beforeEach(addCatalog)
  afterEach(async () => {
    cleanup()
    await dropCatalog()
  })

  it.each([['stringSchema', asString], ['schema', asObject]])('shows Italian under it, via %s', async (_name, widgetData) => {
    await setLocale('it')
    state.data = form(widgetData)
    renderIt()
    expect(await screen.findByText('Repliche')).toBeTruthy()
    expect(screen.getByText('Quante copie girano')).toBeTruthy()
    expect(screen.queryByText('Replicas')).toBeNull()
    expect(screen.getByText('Plain title')).toBeTruthy()
  })

  it.each([['stringSchema', asString], ['schema', asObject]])('shows the literal under en, via %s', async (_name, widgetData) => {
    state.data = form(widgetData)
    renderIt()
    expect(await screen.findByText('Replicas')).toBeTruthy()
    expect(screen.getByText('How many copies run')).toBeTruthy()
  })

  it.each([['stringSchema', asString], ['schema', asObject]])('re-renders the labels when the language switches en, it, en, via %s', async (_name, widgetData) => {
    state.data = form(widgetData)
    renderIt()
    expect(await screen.findByText('Replicas')).toBeTruthy()
    await act(async () => { await setLocale('it') })
    expect(await screen.findByText('Repliche')).toBeTruthy()
    expect(screen.queryByText('Replicas')).toBeNull()
    await act(async () => { await setLocale('en') })
    expect(await screen.findByText('Replicas')).toBeTruthy()
    expect(screen.queryByText('Repliche')).toBeNull()
  })

  it('keeps the literal when the key has no entry', async () => {
    await setLocale('it')
    state.data = form({ ...asString, stringSchema: JSON.stringify({ properties: { x: { title: 'Kept', titleKey: 'test.form.absent', type: 'string' } }, type: 'object' }) })
    renderIt()
    expect(await screen.findByText('Kept')).toBeTruthy()
  })
})
