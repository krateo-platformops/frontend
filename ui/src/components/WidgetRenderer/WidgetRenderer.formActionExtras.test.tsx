// @vitest-environment jsdom
/**
 * A form whose own action hands the page a value (`onSuccessSetExtras`: "Test fetch" and the test's name) keeps what is typed in it.
 * The value is part of every widget's read key, the container's too, so the page reads again. REAL Flex, REAL Form, REAL WidgetRenderer
 * and widget read; only `fetch` is faked, and every read that carries the value waits until the test lets it go.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { PageActionExtrasProvider, usePageActionExtrasWriter } from '../../context/PageActionExtrasContext'
import { RoutesContext, type RoutesContextType } from '../../context/routesContextObject'
import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'
import FlexModule from '../../widgets/Flex'
import FormModule from '../../widgets/Form'
import { registerWidget } from '../../widgets/registry'
import type { WidgetModule } from '../../widgets/widget-module'

import WidgetRenderer from './WidgetRenderer'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

registerWidget(FormModule as unknown as WidgetModule<unknown>)
registerWidget(FlexModule as unknown as WidgetModule<unknown>)

const endpointOf = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=${name}&namespace=test-ns`
const meta = (name: string) => ({ annotations: {}, creationTimestamp: '2026-01-01T00:00:00Z', generation: 1, name, namespace: 'test-ns', resourceVersion: '1', uid: `uid-${name}` })
const flex = {
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: meta('column'),
  spec: {},
  status: {
    resourcesRefs: { items: [{ allowed: true, id: 'form', path: endpointOf('forms', 'registry'), verb: 'GET' }] },
    widgetData: { allowedResources: ['forms'], items: [{ resourceRefId: 'form' }], vertical: true },
  },
}
/** Save is off until a test succeeded, as the chart computes it from the value the test handed the page. */
const form = (tested: boolean) => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Form',
  metadata: meta('registry'),
  spec: {},
  status: {
    resourcesRefs: { items: [{ allowed: true, id: 'save', path: endpointOf('registries', ''), verb: 'POST' }] },
    widgetData: {
      actions: { rest: [{ id: 'save', resourceRefId: 'save', type: 'rest' }] },
      buttonConfig: { primary: { label: 'Save registry' } },
      clearExtrasOnEdit: ['probeName'],
      initialValues: {},
      schema: { properties: { url: { title: 'URL', type: 'string' } }, required: ['url'], type: 'object' },
      submitActionId: 'save',
      submitDisabled: !tested,
    },
  },
})

const noRoutes = { reloadRoutes: () => undefined, routes: [] } as unknown as RoutesContextType

const waiting: Array<() => void> = []
const letGo = () => act(async () => {
  for (const release of waiting.splice(0)) { release() }
  await Promise.resolve()
})
const json = (body: unknown) => new Response(JSON.stringify(body), { headers: { 'Content-Type': 'application/json' }, status: 200 })
const answer = (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
  const url = input instanceof Request ? input.url : String(input)
  const sent = `${url} ${typeof init?.body === 'string' ? init.body : ''}`
  const tested = sent.includes('probe-1')
  const body = url.includes('resource=forms') ? form(tested) : flex
  if (!tested) { return Promise.resolve(json(body)) }
  return new Promise((resolve) => {
    waiting.push(() => { resolve(json(body)) })
  })
}

let writer: ReturnType<typeof usePageActionExtrasWriter> | undefined
const Writer = () => {
  writer = usePageActionExtrasWriter()
  return null
}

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
})
beforeEach(() => {
  localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', user: { displayName: 'Ada', username: 'ada' } }))
  vi.stubGlobal('fetch', vi.fn(answer))
})
afterEach(() => {
  cleanup()
  waiting.length = 0
  vi.unstubAllGlobals()
  localStorage.clear()
})

const box = () => screen.getByRole<HTMLInputElement>('textbox')
const save = () => screen.getByRole<HTMLButtonElement>('button', { name: /Save registry/ })
const open = async () => {
  render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 60_000 } } })}>
      <WidgetTransportProvider value={signedInTransport}>
        <MemoryRouter>
          <RoutesContext.Provider value={noRoutes}>
            <App><PageActionExtrasProvider><Writer /><WidgetRenderer widgetEndpoint={endpointOf('flexes', 'column')} /></PageActionExtrasProvider></App>
          </RoutesContext.Provider>
        </MemoryRouter>
      </WidgetTransportProvider>
    </QueryClientProvider>,
  )
  await waitFor(() => { expect(box()).toBeTruthy() })
}

describe('a form whose action hands the page a value', () => {
  it('keeps what was typed while the page reads again and after, and Save follows the new answer', async () => {
    await open()
    fireEvent.change(box(), { target: { value: 'https://registry.example/charts' } })
    const typedIn = box()
    expect(save().disabled).toBe(true)
    act(() => { writer?.set({ probeName: 'probe-1' }) })
    await waitFor(() => { expect(waiting.length).toBeGreaterThan(0) })
    expect(box()).toBe(typedIn)
    expect(box().value).toBe('https://registry.example/charts')
    expect(save().disabled).toBe(true)
    await letGo()
    await letGo()
    await waitFor(() => { expect(save().disabled).toBe(false) })
    expect(box()).toBe(typedIn)
    expect(box().value).toBe('https://registry.example/charts')
  })

  it('an edit drops the value: Save is off again and the new text stays', async () => {
    await open()
    fireEvent.change(box(), { target: { value: 'https://registry.example/charts' } })
    act(() => { writer?.set({ probeName: 'probe-1' }) })
    await waitFor(() => { expect(waiting.length).toBeGreaterThan(0) })
    await letGo()
    await letGo()
    await waitFor(() => { expect(save().disabled).toBe(false) })
    fireEvent.change(box(), { target: { value: 'https://registry.example/other' } })
    await waitFor(() => { expect(save().disabled).toBe(true) })
    expect(box().value).toBe('https://registry.example/other')
  })
})
