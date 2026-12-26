// @vitest-environment jsdom

/**
 * A widget the public source hides (`visibleWhenSource`) starts no read of its children ahead, and the renderer and the read-ahead agree on EVERY case
 * (the source says yes, no, lacks the field, is gone, answers a page that is not JSON, is off the allowlist, is not named at all): the same widget data,
 * the same source answers, run through the real renderer (is the widget drawn?) and through prefetchChildren (is its child read?). A case where the
 * two differ is a read made for nothing (read-ahead more than drawn) or a round lost (drawn more than read ahead).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from '../components/WidgetRenderer/WidgetRenderer'
import { createAnonymousTransport } from '../public/anonymousTransport'
import { WidgetTransportProvider } from '../transport/widgetTransport'
import type { Widget } from '../types/Widget'
import ParagraphModule from '../widgets/Paragraph'
import { registerWidget } from '../widgets/registry'
import type { WidgetModule } from '../widgets/widget-module'

import { prefetchChildren } from './prefetchChildren'

const state: { data: unknown } = vi.hoisted(() => ({ data: undefined }))

vi.mock('./useWidgetQuery', () => ({
  useWidgetQuery: () => ({
    isFetchingResourcesRefs: false,
    queryResult: { data: state.data, dataUpdatedAt: 1, error: null, fetchNextPage: () => Promise.resolve(), hasNextPage: false, isFetching: false, isFetchingNextPage: false, isLoading: false, isPending: false, status: 'success' },
    serverPagination: undefined,
    timedOut: false,
    widgetId: 'w',
  }),
}))
vi.mock('../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))

registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const SOURCE_PATH = '/request-access/api/v1/config'
const CHILD = '/call?resource=paragraphs&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=child&namespace=ns'
const when = { equals: true, field: 'resendEnabled' }

type Reply = () => Promise<Response>
const json = (body: unknown): Reply => () => Promise.resolve(new Response(JSON.stringify(body), { status: 200 }))
const status = (code: number): Reply => () => Promise.resolve(new Response('', { status: code }))

interface Case { name: string; reply: Reply; data: Record<string, unknown> }
const withSource = { publicSource: { path: SOURCE_PATH }, visibleWhenSource: when }
const cases: Case[] = [
  { data: withSource, name: 'the source says yes', reply: json({ resendEnabled: true }) },
  { data: withSource, name: 'the source says no', reply: json({ resendEnabled: false }) },
  { data: withSource, name: 'the source lacks the field', reply: json({ other: 1 }) },
  { data: withSource, name: 'the source is gone (404)', reply: status(404) },
  { data: withSource, name: 'the source fails (503)', reply: status(503) },
  { data: withSource, name: 'the source cannot be reached', reply: () => Promise.reject(new TypeError('network')) },
  { data: withSource, name: 'the source answers a page that is not JSON', reply: () => Promise.resolve(new Response('<html>', { status: 200 })) },
  { data: withSource, name: 'the source answers a list, not an object', reply: json([true]) },
  { data: { publicSource: { path: '/call?x=1' }, visibleWhenSource: when }, name: 'a path off the allowlist', reply: json({ resendEnabled: true }) },
  { data: { visibleWhenSource: when }, name: 'no source named at all', reply: json({ resendEnabled: true }) },
  { data: { publicSource: { path: SOURCE_PATH } }, name: 'no visibleWhenSource: always drawn', reply: status(404) },
]

const transportFor = (reply: Reply, onChild: () => void) => {
  vi.stubGlobal('fetch', vi.fn((url: string) => {
    if (!String(url).includes('/call?')) { return reply() }
    onChild()
    return Promise.resolve(new Response(JSON.stringify({ kind: 'Paragraph', metadata: { name: 'child' } }), { status: 200 }))
  }))
  return createAnonymousTransport({ postAllowlist: ['/request-access/api/v1/'] })
}

const paragraph = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Paragraph',
  metadata: { annotations: {}, creationTimestamp: '', generation: 1, name: 'p', namespace: 'ns', resourceVersion: '1', uid: 'u' },
  spec: { actions: {}, resourcesRefs: { items: [] }, widgetData },
  status: { resourcesRefs: { items: [] }, widgetData },
} as unknown as Widget)

const flex = (widgetData: Record<string, unknown>): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: { name: 'parent', namespace: 'ns' },
  status: { resourcesRefs: { items: [{ allowed: true, id: 'c', path: CHILD, payload: {}, verb: 'GET' }] }, widgetData: { ...widgetData, items: [{ resourceRefId: 'c' }] } },
} as unknown as Widget)

const drawn = async (data: Record<string, unknown>, reply: Reply): Promise<boolean> => {
  state.data = paragraph({ ...data, text: 'Resend the link' })
  const transport = transportFor(reply, () => undefined)
  const view = render(
    <QueryClientProvider client={new QueryClient()}>
      <MemoryRouter>
        <WidgetTransportProvider value={transport}>
          <WidgetRenderer widgetEndpoint='/call?resource=paragraphs&apiVersion=widgets.templates.krateo.io%2Fv1beta1&name=p&namespace=ns' />
        </WidgetTransportProvider>
      </MemoryRouter>
    </QueryClientProvider>,
  )
  // Settled: the source read (if any) has answered and the renderer had its chance to draw.
  await new Promise((resolve) => { setTimeout(resolve, 80) })
  const shown = (view.container.textContent ?? '').includes('Resend the link')
  view.unmount()
  return shown
}

const readAhead = async (data: Record<string, unknown>, reply: Reply): Promise<boolean> => {
  let childReads = 0
  const transport = transportFor(reply, () => { childReads += 1 })
  prefetchChildren(new QueryClient(), flex(data), { baseUrl: 'http://snowplow.test', childExtrasParam: '', extrasInBody: false, isWanted: () => true, liveRefresh: false, search: new URLSearchParams(), transport })
  await new Promise((resolve) => { setTimeout(resolve, 80) })
  return childReads > 0
}

describe('read-ahead and renderer agree on a widget the public source may hide', () => {
  it.each(cases)('$name', async ({ data, reply }) => {
    const isDrawn = await drawn(data, reply)
    const isRead = await readAhead(data, reply)
    expect(isRead, 'children read ahead exactly when the widget is drawn').toBe(isDrawn)
  })

  it('CONTROL: the cases are not all the same answer (some draw, some do not)', async () => {
    const outcomes = await Promise.all([drawn(withSource, json({ resendEnabled: true })), drawn(withSource, json({ resendEnabled: false }))])
    expect(outcomes).toEqual([true, false])
  })

  it('a hidden widget reads its source once and its children never; the source is shared, not read twice', async () => {
    let sourceReads = 0
    const reply: Reply = () => {
      sourceReads += 1
      return json({ resendEnabled: false })()
    }
    expect(await readAhead(withSource, reply)).toBe(false)
    await waitFor(() => { expect(sourceReads).toBe(1) })
  })
})
