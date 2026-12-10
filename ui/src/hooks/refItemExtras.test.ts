/**
 * A resourcesRefs ITEM'S OWN EXTRAS (snowplow #1792) are sent on the child's read.
 *
 * snowplow does not call a non-inline ref: it hands the SPA the ref's `path` and `extras`, and the child
 * is read at that path with them. They win over the parent request's, are never a reserved key, and are
 * part of the key every reader shares (RefChild's render, the prefetch, a drawer opened from an action).
 */
import { QueryClient } from '@tanstack/react-query'
import { describe, expect, it, vi } from 'vitest'

import type { ResourceRef, Widget, WidgetAction } from '../types/Widget'
import { foldEmbeddedExtras, refEndpoint } from '../utils/refExtras'
import { getEndpointUrl } from '../utils/utils'

import { runOpenDrawer } from './actionNavigate'
import { prefetchableChildEndpoints, prefetchChildren } from './prefetchChildren'
import type { ActionContext } from './useHandleActions'
import { fetchWidgetPage, type WidgetRead, widgetQueryKey } from './widgetRequest'

vi.mock('./refreshSse', () => ({ recordRefreshHeaders: vi.fn() }))

const BASE = 'http://sp'
const ref = (id: string, extras?: Record<string, unknown>, verb = 'GET') => ({ allowed: true, ...(extras ? { extras } : {}), id, path: `/call?resource=x&name=${id}`, payload: {}, verb }) as unknown as ResourceRef

const flex = (refs: ResourceRef[]): Widget => ({
  apiVersion: 'widgets.templates.krateo.io/v1beta1',
  kind: 'Flex',
  metadata: { name: 'parent', namespace: 'krateo-system' },
  status: { resourcesRefs: { items: refs }, widgetData: { items: refs.map((item) => ({ resourceRefId: item.id })) } },
} as unknown as Widget)

const readOf = (url: string, extrasParam: string, extrasInBody = false) => {
  const fetch = vi.fn((_url: string, _init?: RequestInit) => Promise.resolve(new Response(JSON.stringify({ kind: 'Paragraph' }), { status: 200 })))
  const read: WidgetRead = { extrasInBody, extrasParam, transport: { fetch, onUnauthorized: vi.fn() }, url }
  return { fetch, read }
}

describe('what the child\'s read sends', () => {
  it('a child with item extras requests the parent\'s extras merged with them', async () => {
    const { fetch, read } = readOf(`${BASE}${refEndpoint(ref('a', { currency: 'EUR' }))}`, '{"q":"x"}')
    await fetchWidgetPage(read, {})
    const url = new URL(fetch.mock.calls[0][0])
    expect(JSON.parse(url.searchParams.get('extras') ?? '')).toEqual({ currency: 'EUR', q: 'x' })
    expect(url.searchParams.getAll('extras')).toHaveLength(1)
  })

  it('the item wins over the parent on a shared key, in place', async () => {
    const { fetch, read } = readOf(`${BASE}${refEndpoint(ref('a', { currency: 'EUR' }))}`, '{"currency":"USD","q":"x"}')
    await fetchWidgetPage(read, {})
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('extras')).toBe('{"currency":"EUR","q":"x"}')
  })

  it('a child without item extras sends the URL it sends today, byte for byte', async () => {
    const plain = readOf(`${BASE}${refEndpoint(ref('a'))}`, '{"q":"x"}')
    await fetchWidgetPage(plain.read, {})
    const url = new URL(`${BASE}/call?resource=x&name=a`)
    url.searchParams.set('extras', '{"q":"x"}')
    expect(plain.fetch.mock.calls[0][0]).toBe(url.toString())
    expect(refEndpoint(ref('a'))).toBe('/call?resource=x&name=a')
    expect(refEndpoint(ref('a', {}))).toBe('/call?resource=x&name=a')
  })

  it('with only item extras and no parent envelope, they are the envelope', async () => {
    const { fetch, read } = readOf(`${BASE}${refEndpoint(ref('a', { currency: 'EUR' }))}`, '')
    await fetchWidgetPage(read, {})
    expect(new URL(fetch.mock.calls[0][0]).searchParams.get('extras')).toBe('{"currency":"EUR"}')
  })

  it('the in-body variant carries the merge in the body and none in the URL', async () => {
    const { fetch, read } = readOf(`${BASE}/call?resource=x&name=a${refEndpoint(ref('a', { currency: 'EUR' })).replace('/call?resource=x&name=a', '')}`, '{"fragment":"f"}', true)
    await fetchWidgetPage(read, {})
    const [[url, init]] = fetch.mock.calls
    expect(new URL(url).pathname).toBe('/call/read')
    expect(new URL(url).searchParams.has('extras')).toBe(false)
    expect(JSON.parse(init?.body as string)).toEqual({ extras: { currency: 'EUR', fragment: 'f' } })
  })

  it('the reserved names are dropped, never overriding the parent', () => {
    const reserved = { currency: 'EUR', displayName: 'Mallory', groups: 'system:masters', slice: '{}', tz: 'UTC', username: 'root' }
    expect(refEndpoint(ref('a', reserved))).toContain(encodeURIComponent('{"currency":"EUR"}'))
    // Even when a hand-written endpoint carries them, the fold drops them.
    const url = new URL(`${BASE}/call?resource=x&name=a`)
    url.searchParams.set('extras', JSON.stringify(reserved))
    expect(foldEmbeddedExtras(url, '{"username":"ada","displayName":"Ada"}')).toBe('{"username":"ada","displayName":"Ada","currency":"EUR"}')
    // Only reserved keys: nothing is added, and the ref reads as a plain one.
    expect(refEndpoint(ref('a', { username: 'root' }))).toBe('/call?resource=x&name=a')
  })

  it('a value that is not a string is not sent', () => {
    expect(refEndpoint(ref('a', { limit: 5, ok: 'yes' }))).toContain(encodeURIComponent('{"ok":"yes"}'))
    expect(refEndpoint(ref('a', { limit: 5 }))).toBe('/call?resource=x&name=a')
  })

  it('a ref that is not a GET read is left as it is', () => {
    expect(refEndpoint(ref('a', { currency: 'EUR' }, 'POST'))).toBe('/call?resource=x&name=a')
  })
})

describe('one key for every reader', () => {
  it('the prefetch endpoint equals the endpoint the render reads, so the keys are equal', () => {
    const refs = [ref('a', { currency: 'EUR' }), ref('b')]
    const widget = flex(refs)
    const prefetched = prefetchableChildEndpoints(widget, new URLSearchParams())
    const rendered = refs.map((item) => getEndpointUrl(item.id, { items: refs }))
    expect(prefetched).toEqual(rendered)
    expect(prefetched.map((endpoint) => widgetQueryKey(endpoint, '{"q":"x"}'))).toEqual(rendered.map((endpoint) => widgetQueryKey(endpoint as string, '{"q":"x"}')))
  })

  it('two refs to one child with different extras are two keys, and a child with none keeps its old key', () => {
    const eur = refEndpoint(ref('a', { currency: 'EUR' }))
    const usd = refEndpoint(ref('a', { currency: 'USD' }))
    expect(widgetQueryKey(eur, '')).not.toEqual(widgetQueryKey(usd, ''))
    expect(widgetQueryKey(refEndpoint(ref('a')), '')).toEqual(['widgets', '/call?name=a&resource=x', ''])
  })

  it('the prefetch reads each with its own extras, merged over the parent\'s', async () => {
    const fetch = vi.fn((url: string) => Promise.resolve(new Response(JSON.stringify({ kind: 'Paragraph', metadata: { name: new URL(url).searchParams.get('name') } }), { status: 200 })))
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: 30_000 } } })
    prefetchChildren(queryClient, flex([ref('a', { currency: 'EUR' }), ref('b', { currency: 'USD' })]), {
      baseUrl: BASE, childExtrasParam: '{"q":"x"}', extrasInBody: false, isWanted: () => true, liveRefresh: false, search: new URLSearchParams(), transport: { fetch, onUnauthorized: vi.fn() },
    })
    await vi.waitFor(() => { expect(fetch).toHaveBeenCalledTimes(2) })
    const sent: Record<string, string | null> = Object.fromEntries(fetch.mock.calls.map(([url]) => [new URL(url).searchParams.get('name') ?? '', new URL(url).searchParams.get('extras')]))
    expect(sent).toEqual({ a: '{"q":"x","currency":"EUR"}', b: '{"q":"x","currency":"USD"}' })
  })

  it('a drawer opened from an action reads the ref with its extras', () => {
    const ctx = { openDrawer: vi.fn(), setLoading: vi.fn() }
    runOpenDrawer({ id: 'd', resourceRefId: 'a', type: 'openDrawer' } as unknown as WidgetAction & { type: 'openDrawer' }, ref('a', { currency: 'EUR' }), ctx as unknown as ActionContext)
    expect((ctx.openDrawer.mock.calls[0][0] as { widgetEndpoint: string }).widgetEndpoint).toBe(refEndpoint(ref('a', { currency: 'EUR' })))
  })
})
