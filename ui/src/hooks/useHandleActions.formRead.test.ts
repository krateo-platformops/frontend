/**
 * A Form whose submit READS: it asks for something and opens the next page with what was typed. Nothing is written.
 *
 * The definition below is the shape such a form has in a chart: a GET ref with a name and a namespace, no payload,
 * and an onSuccessNavigateTo that builds the address from the form's values.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { t } from '../i18n'
import type { ResourcesRefs } from '../types/Widget'
import { JqEvaluationError } from '../utils/jq-expression'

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

describe('what the redirect expression is given as .json', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  const answer = (body: object) => vi.fn((_url: string, _init: RequestInit) => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response))
  const inputOf = (ctx: ActionContext) => (ctx.resolveJq as ReturnType<typeof vi.fn>).mock.calls[0]?.[1] as { json: Record<string, unknown> }

  it('a read, which builds no body: the values the person typed (the input is the one the expression reads)', async () => {
    const { ctx } = await submit()
    expect(inputOf(ctx).json).toEqual(VALUES)
  })

  it('a write: its built body, with the values added only where the body says nothing; the body wins', async () => {
    vi.stubGlobal('fetch', answer({ metadata: { name: 'n', namespace: 'ns' } }))
    const ctx = makeCtx()
    const write: ResourcesRefs = { items: [{ allowed: true, id: 'w', path: '/api/x', payload: { metadata: { name: 'from-body' }, url: 'body-url' }, verb: 'POST' }] }
    await dispatchAction({ headers: [], id: 'a', onSuccessNavigateTo: '${ .json.url }', resourceRefId: 'w', type: 'rest' }, { customPayload: VALUES, resourcesRefs: write }, ctx)
    expect(inputOf(ctx).json).toEqual({ metadata: { name: 'from-body' }, url: 'body-url', version: '1.3.0' })
  })

  it('never a secret field of the form', async () => {
    const { ctx } = await (async () => {
      vi.stubGlobal('fetch', answer({}))
      const context = makeCtx()
      await dispatchAction({ headers: [], id: 'r', onSuccessNavigateTo: '${ .json.url }', resourceRefId: 'state-read', type: 'rest' }, { customPayload: { ...VALUES, token: 'hunter2' }, resourcesRefs: refs, secretPaths: [['token']] }, context)
      return { ctx: context }
    })()
    expect(JSON.stringify(inputOf(ctx))).not.toContain('hunter2')
  })

  it('an expression the server cannot evaluate does not navigate, and the person is told the page could not be opened', async () => {
    vi.stubGlobal('fetch', answer({}))
    const ctx = makeCtx()
    ctx.resolveJq = vi.fn(() => Promise.reject(new JqEvaluationError('x', new Error('API request failed: 500'))))
    await dispatchAction({ headers: [], id: 'r', onSuccessNavigateTo: '${ .json.url | split("/") }', resourceRefId: 'state-read', type: 'rest' }, { customPayload: VALUES, resourcesRefs: refs }, ctx)
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.jq-failed.read-description'), message: t('app.common.actions.jq-failed.read-title') }))
  })
})
