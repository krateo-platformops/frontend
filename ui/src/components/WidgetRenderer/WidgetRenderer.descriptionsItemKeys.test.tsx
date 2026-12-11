// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- the ${…} jq DSL of a widgetDataTemplate is the thing the widget fixture carries */
/**
 * A Descriptions item that a `widgetDataTemplate` jq program emitted names its catalog key beside its
 * literal (`label` + `labelKey`, as the tag-governance drawers' fact lists do). snowplow writes the
 * template's output into the widget data before the browser gets it, and the renderer resolves keys over
 * that data at any depth, arrays included, so the catalog text wins under `it` and the literal under `en`.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import itCatalog from '../../i18n/it.json'
import { setLocale } from '../../i18n/locale'
import { resolveWidgetKeys } from '../../i18n/resolveWidget'
import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import DescriptionsModule from '../../widgets/Descriptions'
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

// antd Descriptions reads matchMedia for its responsive columns; jsdom has none.
beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

registerWidget(DescriptionsModule as unknown as WidgetModule<unknown>)

const ENDPOINT = '/call?resource=descriptions&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=d&namespace=ns'

// What the template emitted (the items are computed from the clicked row), as status.widgetData carries it.
const items = [
  { label: 'Kind', labelKey: 'app.tag-governance.fix-facts.kind.label', value: 'Deployment' },
  { label: 'Name', labelKey: 'app.tag-governance.fix-facts.name.label', value: 'web' },
  { label: 'Only a literal', value: 'x' },
]

const descriptions = (): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Descriptions',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'd', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { widgetData: { items: [] }, widgetDataTemplate: [{ expression: '${ [ {label: "Kind"} ] }', forPath: 'items' }] },
  status: { widgetData: { items } },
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

describe('a template-emitted Descriptions item with a labelKey', () => {
  afterEach(async () => {
    cleanup()
    await setLocale('en')
  })

  it('reads the Italian catalog text under it, and keeps the literal of an item without a key', async () => {
    await setLocale('it')
    state.data = descriptions()
    renderIt()
    expect(await screen.findByText(itCatalog['app.tag-governance.fix-facts.name.label'])).toBeTruthy()
    expect(screen.getByText('Only a literal')).toBeTruthy()
  })

  it('reads the English catalog text under en', async () => {
    await setLocale('en')
    state.data = descriptions()
    renderIt()
    expect(await screen.findByText('Name')).toBeTruthy()
    expect(screen.queryByText('app.tag-governance.fix-facts.name.label')).toBeNull()
  })
})

describe('a Form schema `oneOf` option with a titleKey', () => {
  // An access-review "on expiry" choice: a const and its title, inside schema.properties.<field>.oneOf[].
  const form = (): Widget => ({
    apiVersion: 'widgets.templates.krateo.io/v1beta1',
    kind: 'Form',
    metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'f', namespace: 'ns', resourceVersion: '1', uid: 'u' },
    spec: { widgetData: {} },
    status: {
      widgetData: {
        schema: {
          properties: {
            onExpiry: {
              oneOf: [
                { const: 'keep', title: 'kept', titleKey: 'app.tag-governance.fix-facts.name.label' },
                { const: 'revoke', title: 'revoked' },
              ],
              type: 'string',
            },
          },
          type: 'object',
        },
      },
    },
  } as unknown as Widget)
  const options = (widget: Widget) => ((widget.status as unknown as { widgetData: { schema: { properties: { onExpiry: { oneOf: { title: string; titleKey?: string }[] } } } } }).widgetData.schema.properties.onExpiry.oneOf)

  it('resolves to the catalog text, drops the key, and leaves an option without one', async () => {
    await setLocale('it')
    const [keyed, plain] = options(resolveWidgetKeys(form(), 'Form'))
    expect(keyed.title).toBe(itCatalog['app.tag-governance.fix-facts.name.label'])
    expect(keyed.titleKey).toBeUndefined()
    expect(plain.title).toBe('revoked')
    await setLocale('en')
  })
})
