// @vitest-environment jsdom
/**
 * The same form opened at another address or for another object starts afresh: nothing typed for the first one is carried
 * over, shown or sent. REAL Form through REAL WidgetRenderer and REAL widget read; only `fetch` is faked.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { WidgetExtrasProvider } from '../../context/WidgetExtrasContext'
import { refreshManager } from '../../hooks/refreshSse'
import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import FormModule from '../../widgets/Form'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

const { handleActionMock } = vi.hoisted(() => ({ handleActionMock: vi.fn() }))

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({
    config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } },
    isLoading: false,
    refetch: () => Promise.resolve(),
  }),
}))

vi.mock('../FiltesProvider/FiltersProvider', () => ({
  useFilter: () => ({ isWidgetFilteredByProps: () => false }),
}))

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: handleActionMock, isActionLoading: false }),
}))

registerWidget(FormModule as unknown as WidgetModule<unknown>)

/** A form with one text field and its starting value; fresh objects on every call, as a read gives. */
const makeFormWidget = (opts: { clusterOptions?: string[]; freshness?: boolean; initialValues?: Record<string, unknown> } = {}): Widget => {
  const { clusterOptions = ['alpha', 'beta'], freshness, initialValues } = opts
  return {
    apiVersion: 'widgets.templates.krateo.io/v1beta1',
    kind: 'Form',
    metadata: {
      annotations: {},
      creationTimestamp: '2026-01-01T00:00:00Z',
      generation: 1,
      name: 'test-form',
      namespace: 'test-ns',
      resourceVersion: '1',
      uid: 'uid-form-1',
    },
    spec: (freshness === undefined ? {} : { freshness }) as never,
    status: {
      actions: {},
      resourcesRefs: { items: [] },
      widgetData: {
        actions: { rest: [{ id: 'submit-action', resourceRefId: 'ref-1', type: 'rest' }] },
        ...(initialValues ? { initialValues } : {}),
        schema: {
          properties: {
            clusterName: { type: 'string' },
            clusters: { items: { enum: clusterOptions, type: 'string' }, type: 'array' },
          },
          required: ['clusters'],
          type: 'object',
        },
        submitActionId: 'submit-action',
      },
    },
  }
}

const endpointOf = (name: string) => `/call?resource=forms&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=${name}&namespace=test-ns`

// Each read answers with the object it was asked for: the form at `?name=b`, or with the extras of `b`, starts with "b".
const answer = (input: RequestInfo | URL): Promise<Response> => {
  const url = new URL(input instanceof Request ? input.url : String(input))
  const extras = JSON.parse(url.searchParams.get('extras') ?? '{}') as { thing?: string }
  const thing = extras.thing ?? url.searchParams.get('name') ?? ''
  return Promise.resolve(new Response(JSON.stringify(makeFormWidget({ initialValues: { clusterName: `value of ${thing}` } })), { headers: { 'Content-Type': 'application/json' }, status: 200 }))
}

const getInput = (): HTMLInputElement => {
  const input = document.querySelector<HTMLElement>('[id$="__clusterName"]')
  expect(input).toBeTruthy()
  return input as HTMLInputElement
}

beforeAll(() => {
  // antd needs these browser APIs; jsdom has neither.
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

afterEach(() => {
  cleanup()
  // The live list is one for the whole file: that of one test ends with it.
  refreshManager.reset()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const client = () => new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })
const opened = (queryClient: QueryClient, endpoint: string, extras?: Record<string, unknown>) => (
  <QueryClientProvider client={queryClient}>
    <WidgetTransportProvider value={signedInTransport}>
      <MemoryRouter>
        <App>
          <WidgetExtrasProvider extras={extras}><WidgetRenderer widgetEndpoint={endpoint} /></WidgetExtrasProvider>
        </App>
      </MemoryRouter>
    </WidgetTransportProvider>
  </QueryClientProvider>
)

const shows = (value: string) => waitFor(() => { expect(getInput().value).toBe(value) })

describe('the same form opened for another object', () => {
  beforeEach(() => { localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', user: { displayName: 'Ada', username: 'ada' } })) })

  // B is opened first, so its answer is cached and drawn at once: the case in which React keeps the form that is there.
  it.each([
    { a: {}, b: { name: 'b' }, where: 'at another address' },
    { a: { extras: 'a' }, b: { extras: 'b' }, where: 'in a drawer for another object' },
  ])('starts afresh $where', async ({ a, b }) => {
    const open = (queryClient: QueryClient, { extras, name = 'a' }: { extras?: string; name?: string }) => opened(queryClient, endpointOf(name), extras ? { thing: extras } : undefined)
    vi.stubGlobal('fetch', vi.fn(answer))
    const queryClient = client()
    const view = render(open(queryClient, b))
    await shows('value of b')
    view.rerender(open(queryClient, a))
    await shows('value of a')
    fireEvent.change(getInput(), { target: { value: 'typed for A' } })
    view.rerender(open(queryClient, b))
    await shows('value of b')
  })

  it('keeps what was typed when the same read brings a new answer', async () => {
    let title = 'first'
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify(makeFormWidget({ clusterOptions: [title], initialValues: { clusterName: title } })), { headers: { 'Content-Type': 'application/json' }, status: 200 }))))
    const queryClient = client()
    render(opened(queryClient, endpointOf('a')))
    await shows('first')
    fireEvent.change(getInput(), { target: { value: 'typed' } })
    title = 'second'
    await queryClient.refetchQueries()
    // The portal also asks the platform what it can do, a moment after a widget is there: only the reads of this form count.
    const called = vi.mocked(fetch).mock.calls.map(([input]) => new URL(input instanceof Request ? input.url : String(input)))
    const readsOfForm = called.filter(({ pathname, searchParams }) => pathname === '/call' && searchParams.get('resource') === 'forms' && searchParams.get('name') === 'a')
    expect(readsOfForm, `called: ${called.join(' | ')}`).toHaveLength(2)
    expect(called.filter((url) => !readsOfForm.includes(url) && url.pathname !== '/capabilities').map(String)).toEqual([])
    await shows('typed')
  })
})
