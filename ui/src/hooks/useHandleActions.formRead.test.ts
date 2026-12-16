/**
 * A Form whose submit READS: it asks for something and opens the next page with what was typed. Nothing is written.
 *
 * The definition below is the shape such a form has in a chart: a GET ref with a name and a namespace, no payload,
 * and an onSuccessNavigateTo that builds the address from the form's values.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

const PATH = '/call?apiVersion=templates.krateo.io%2Fv1&resource=restactions&name=catalog-state&namespace=krateo-system'
const NEXT = '/catalog/add?name=shop&url=oci%3A%2F%2Fregistry.example%2Fcharts%2Fshop&version=1.3.0'
const VALUES = { url: 'oci://registry.example/charts/shop', version: '1.3.0' }

const makeCtx = (): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn(() => Promise.resolve(NEXT)),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const refs: ResourcesRefs = { items: [{ allowed: true, id: 'state-read', path: PATH, payload: {}, verb: 'GET' }] }

const submit = async (over: { successMessage?: string } = {}) => {
  const fetchMock = vi.fn((_url: string, _init: RequestInit) => Promise.resolve({
    ok: true,
    status: 200,
    text: () => Promise.resolve(JSON.stringify({ kind: 'RESTAction', metadata: { name: 'catalog-state', namespace: 'krateo-system' }, status: {} })),
  } as unknown as Response))
  vi.stubGlobal('fetch', fetchMock)
  const ctx = makeCtx()
  await dispatchAction({
    headers: [],
    id: 'resolve',
    onSuccessNavigateTo: '${ "/catalog/add?url=" + (.json.url | @uri) }',
    resourceRefId: 'state-read',
    type: 'rest',
    ...over,
  }, { customPayload: VALUES, resourcesRefs: refs }, ctx)
  return { ctx, fetchMock }
}

describe('a Form submit on a read', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('asks for the object the ref names: its name and namespace reach the server unchanged', async () => {
    const { fetchMock } = await submit()
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [[url, init]] = fetchMock.mock.calls
    expect(init.method).toBe('GET')
    expect(init.body).toBeUndefined()
    const sent = new URL(url)
    expect(sent.searchParams.get('name')).toBe('catalog-state')
    expect(sent.searchParams.get('namespace')).toBe('krateo-system')
    expect(url).toBe(`http://sp${PATH}`)
  })

  it('opens the page the action names, with no confirmation and no error', async () => {
    const { ctx } = await submit()
    expect(ctx.navigate).toHaveBeenCalledWith(NEXT)
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('does not say that something was updated: nothing was', async () => {
    const { ctx } = await submit()
    expect(ctx.notification.success).not.toHaveBeenCalled()
  })

  it('still shows a message the action words itself', async () => {
    const { ctx } = await submit({ successMessage: 'The chart was found.' })
    expect(ctx.notification.success).toHaveBeenCalledWith(expect.objectContaining({ description: 'The chart was found.' }))
  })
})
