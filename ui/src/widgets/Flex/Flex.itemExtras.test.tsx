// @vitest-environment jsdom
/**
 * `items[].extras` of a Flex: what an entry hands its child. Through the real renderer, the real Flex and the real reads (only `fetch` is a stub), so what is
 * asserted is the address of each request:
 *   - the child and everything under it are read with the extras, the entry beside it without them;
 *   - they win over the page's query and over what a drawer hands down, and add to the drawer's;
 *   - a new value reads the child again and shows its loading state, never the answer given for the earlier value (two people with the same page open:
 *     the Flex is what is pushed, the child cannot be);
 *   - the read a parent starts ahead and the child's own are ONE request;
 *   - an entry without extras, or with none that is text, is read as it always was.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import type { ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import WidgetRenderer from '../../components/WidgetRenderer'
import { WidgetExtrasProvider } from '../../context/WidgetExtrasContext'
import { canonicalWidgetEndpoint } from '../../hooks/widgetRequest'
import ParagraphModule from '../Paragraph'
import { registerWidget } from '../registry'
import type { WidgetModule } from '../widget-module'

import FlexModule from './index'

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp.test', WIDGET_LIVE_REFRESH_ENABLED: false } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ routes: [], setRoutes: vi.fn() }) }))
vi.mock('../../components/FiltesProvider/FiltersProvider', () => ({ useFilter: () => ({ isWidgetFilteredByProps: () => false }) }))
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))

registerWidget(FlexModule as unknown as WidgetModule<unknown>)
registerWidget(ParagraphModule as unknown as WidgetModule<unknown>)

const api = 'widgets.templates.krateo.io/v1beta1'
const endpoint = (resource: string, name: string) => `/call?resource=${resource}&apiVersion=${api}&name=${name}&namespace=ns`
const ROOT = endpoint('flexes', 'root')

type Item = { extras?: Record<string, unknown>; resourceRefId: string }
const widget = (kind: string, name: string, widgetData: unknown, refs: [string, string][] = []) => {
  const resourcesRefs = { items: refs.map(([resource, id]) => ({ allowed: true, id, path: endpoint(resource, id), payload: {}, verb: 'GET' })) }
  return { apiVersion: api, kind, metadata: { annotations: {}, name, namespace: 'ns', uid: name }, spec: { actions: {}, resourcesRefs, widgetData }, status: { resourcesRefs, widgetData } }
}
const flex = (name: string, items: Item[], resource = 'paragraphs') => widget('Flex', name, { allowedResources: [resource], items }, items.map(({ resourceRefId }) => [resource, resourceRefId]))

/** What the cluster answers, by widget name, and the extras it was asked with. */
let answer: (name: string, extras: Record<string, unknown>) => unknown
/** Requests that stay open until the test lets them go, by widget name. */
let held: Record<string, (() => void)[]>
const requests: { extras: string | null; name: string }[] = []
const extrasOf = (name: string) => requests.filter((request) => request.name === name).map(({ extras }) => extras)
const fetchMock = vi.fn(async (input: string) => {
  const url = new URL(input)
  const name = url.searchParams.get('name') ?? ''
  const extras = url.searchParams.get('extras')
  requests.push({ extras, name })
  if (name in held) {
    await new Promise<void>((resolve) => { held[name].push(resolve) })
  }
  return new Response(JSON.stringify(answer(name, JSON.parse(extras ?? '{}') as Record<string, unknown>)), { headers: { 'Content-Type': 'application/json' }, status: 200 })
})

const mount = (children: ReactNode = <WidgetRenderer widgetEndpoint={ROOT} />, address = '/step') => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
  render(
    <App>
      <MemoryRouter initialEntries={[address]}>
        <QueryClientProvider client={client}>{children}</QueryClientProvider>
      </MemoryRouter>
    </App>,
  )
  /** What a push does: the Flex that follows the cluster is read again, and nothing else. */
  const push = () => act(() => client.invalidateQueries({ predicate: ({ queryKey }) => queryKey[1] === canonicalWidgetEndpoint(ROOT) }))
  return { client, push }
}

beforeEach(() => {
  held = {}
  requests.length = 0
  fetchMock.mockClear()
  vi.stubGlobal('fetch', fetchMock)
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const text = (name: string, value: string) => widget('Paragraph', name, { text: value })

describe('the extras of a Flex item', () => {
  it('reach its child and every widget under it, not the entry beside it; each is requested once', async () => {
    answer = (name) => {
      if (name === 'root') { return widget('Flex', 'root', { allowedResources: ['flexes', 'paragraphs'], items: [{ extras: { rev: 'r1' }, resourceRefId: 'inner' }, { resourceRefId: 'beside' }] }, [['flexes', 'inner'], ['paragraphs', 'beside']]) }
      return name === 'inner' ? flex('inner', [{ resourceRefId: 'leaf' }]) : text(name, `text of ${name}`)
    }
    mount()
    await screen.findByText('text of leaf')
    await screen.findByText('text of beside')
    // One request each: the read a parent starts ahead (hooks/prefetchChildren) has the child's own key.
    expect({ beside: extrasOf('beside'), inner: extrasOf('inner'), leaf: extrasOf('leaf'), root: extrasOf('root') })
      .toEqual({ beside: [null], inner: ['{"rev":"r1"}'], leaf: ['{"rev":"r1"}'], root: [null] })
  })

  it('win over the page\'s query, add to what a drawer hands down and win over it, and a nearer Flex wins over a farther one', async () => {
    answer = (name) => {
      if (name === 'root') { return flex('root', [{ extras: { a: 'item', q: 'item', rev: 'far' }, resourceRefId: 'inner' }], 'flexes') }
      return name === 'inner' ? flex('inner', [{ extras: { rev: 'near' }, resourceRefId: 'leaf' }]) : text(name, `text of ${name}`)
    }
    mount(<WidgetExtrasProvider extras={{ a: 'drawer', b: 'drawer' }}><WidgetRenderer widgetEndpoint={ROOT} /></WidgetExtrasProvider>, '/step?q=query&z=1')
    await screen.findByText('text of leaf')
    expect(extrasOf('root').map((extras) => JSON.parse(extras ?? '{}') as unknown)).toEqual([{ a: 'drawer', b: 'drawer', q: 'query', z: '1' }])
    expect(extrasOf('inner').map((extras) => JSON.parse(extras ?? '{}') as unknown)).toEqual([{ a: 'item', b: 'drawer', q: 'item', rev: 'far', z: '1' }])
    expect(extrasOf('leaf').map((extras) => JSON.parse(extras ?? '{}') as unknown)).toEqual([{ a: 'item', b: 'drawer', q: 'item', rev: 'near', z: '1' }])
  })

  it('a new value reads the child again and never shows the answer given for the earlier one while it waits', async () => {
    let saved = 'r1'
    answer = (name, extras) => (name === 'root' ? flex('root', [{ extras: { rev: saved }, resourceRefId: 'panel' }]) : text(name, `as of ${String(extras.rev)}`))
    const { push } = mount()
    await screen.findByText('as of r1')

    // Somebody else saves; this page is told by the push of the Flex alone.
    saved = 'r2'
    held.panel = []
    await push()
    await waitFor(() => { expect(held.panel).toHaveLength(1) })
    await waitFor(() => { expect(screen.queryByText('as of r1')).toBeNull() })
    await act(async () => {
      held.panel.forEach((go) => { go() })
      await Promise.resolve()
    })
    await screen.findByText('as of r2')
    expect(extrasOf('panel')).toEqual(['{"rev":"r1"}', '{"rev":"r2"}'])
  })

  it('a push with the same value reads the child no more and keeps it on screen', async () => {
    answer = (name) => (name === 'root' ? flex('root', [{ extras: { rev: 'r1' }, resourceRefId: 'panel' }]) : text(name, 'as of r1'))
    const { push } = mount()
    await screen.findByText('as of r1')
    await push()
    await waitFor(() => { expect(extrasOf('root')).toHaveLength(2) })
    expect(screen.getByText('as of r1')).toBeTruthy()
    expect(extrasOf('panel')).toEqual(['{"rev":"r1"}'])
  })

  it('a value that is not text, or is empty, is left out; with none left the child is read as it always was', async () => {
    answer = (name) => (name === 'root'
      ? flex('root', [{ extras: { empty: '', n: 3, rev: 'r1' }, resourceRefId: 'some' }, { extras: { empty: '' }, resourceRefId: 'none' }, { extras: {}, resourceRefId: 'nothing' }])
      : text(name, `text of ${name}`))
    mount()
    await screen.findByText('text of some')
    await screen.findByText('text of none')
    await screen.findByText('text of nothing')
    expect([extrasOf('some'), extrasOf('none'), extrasOf('nothing')]).toEqual([['{"rev":"r1"}'], [null], [null]])
  })

  it('the same child placed twice with different extras is two reads, each in its own place', async () => {
    answer = (name, extras) => (name === 'root'
      ? widget('Flex', 'root', { allowedResources: ['paragraphs'], items: [{ extras: { rev: 'a' }, resourceRefId: 'panel' }, { extras: { rev: 'b' }, resourceRefId: 'panel' }] }, [['paragraphs', 'panel']])
      : text(name, `as of ${String(extras.rev)}`))
    mount()
    await screen.findByText('as of a')
    await screen.findByText('as of b')
    expect(extrasOf('panel').sort()).toEqual(['{"rev":"a"}', '{"rev":"b"}'])
  })
})
