// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
/** A rest row action whose target is built from the row: two kinds, two targets; a row missing a field sends nothing. */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { visibleRowActions } from '../components/RowActions'
import type { ResourceRef, ResourcesRefs, WidgetAction, WidgetActions } from '../types/Widget'

import { targetFields, targetPath, withRowTarget } from './rowTarget'
import { type ActionContext, dispatchAction } from './useHandleActions'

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
  resolveJq: vi.fn((expr: string) => Promise.resolve(`jq:${expr}`)),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const target = { apiVersion: '${apiVersion}', name: '${name}', namespace: '${namespace}', resource: '${resource}' }
const pause: WidgetAction = { headers: [], id: 'pause', resourceRefId: 'pause-ref', target, type: 'rest' }
const ref: ResourceRef = { allowed: true, id: 'pause-ref', path: '/call?resource=placeholder', payload: { spec: { paused: true } }, verb: 'PATCH' }
const refs: ResourcesRefs = { items: [ref] }
const webApp = { apiVersion: 'composition.krateo.io/v1-2-0', name: 'storefront', namespace: 'shop', resource: 'webapps' }
const database = { apiVersion: 'composition.krateo.io/v1-0-3', name: 'orders-db', namespace: 'shop', resource: 'postgresdatabases' }

afterEach(() => { vi.unstubAllGlobals() })

describe('targetPath subresource', () => {
  const grants = { apiVersion: 'identity.krateo.io/v1alpha1', name: 'g1', namespace: 'team-a', resource: 'grants' }

  it('without it the path is exactly what it was (nothing is added)', () => {
    expect(targetPath(target as never, webApp)).toBe('/call?resource=webapps&apiVersion=composition.krateo.io%2Fv1-2-0&name=storefront&namespace=shop')
    expect(targetPath({ ...target, subresource: '' }, webApp)).toBe(targetPath(target as never, webApp))
  })

  it('with it the call carries `subresource`, after the object', () => {
    expect(targetPath({ ...target, subresource: 'status' }, grants)).toBe('/call?resource=grants&apiVersion=identity.krateo.io%2Fv1alpha1&name=g1&namespace=team-a&subresource=status')
  })

  it.each(['status', 'scale', 'ephemeral-containers', 'v2'])('%s is one path segment, so it is sent', (subresource) => {
    expect(targetPath({ ...target, subresource }, grants)).toContain(`&subresource=${subresource}`)
  })

  it.each(['status/x', 'a?b', 'a#b', 'a%2Fb', 'Status', 'a b', '/', '..', 'a.b', '-'])('%s is not one: no path, nothing is sent', (subresource) => {
    expect(targetPath({ ...target, subresource }, grants)).toBeNull()
  })
})

describe('targetPath', () => {
  it('builds the call path from the row, encoding each part', () => {
    expect(targetPath(target as never, webApp)).toBe('/call?resource=webapps&apiVersion=composition.krateo.io%2Fv1-2-0&name=storefront&namespace=shop')
  })

  it('a cluster-scoped target has no namespace', () => {
    expect(targetPath({ apiVersion: 'v1', name: '${name}', resource: 'nodes' }, { name: 'n1' })).toBe('/call?resource=nodes&apiVersion=v1&name=n1')
  })

  it.each([
    ['a missing field', { ...webApp, name: undefined }],
    ['an empty field', { ...webApp, resource: '  ' }],
    ['a list', { ...webApp, name: ['a', 'b'] }],
    ['a missing namespace the target asked for', { ...webApp, namespace: undefined }],
  ])('%s: no path', (_label, row) => {
    expect(targetPath(target as never, row)).toBeNull()
  })

  it('withRowTarget leaves an action with no target alone', () => {
    const plain = { headers: [], id: 'x', resourceRefId: 'pause-ref', type: 'rest' } as WidgetAction
    expect(withRowTarget(plain, ref, webApp)).toBe(ref)
    expect(withRowTarget(pause, ref, { ...webApp, name: '' })).toBeNull()
  })

  it('names the row fields a target needs', () => {
    expect(targetFields(pause).sort()).toEqual(['apiVersion', 'name', 'namespace', 'resource'])
    expect(targetFields(undefined)).toEqual([])
  })
})

describe('dispatch of a row action with a target', () => {
  const run = async (row: Record<string, unknown>, confirm = true) => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') } as unknown as Response))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    ctx.confirm = vi.fn(() => Promise.resolve(confirm))
    await dispatchAction(pause, { customPayload: row, resourcesRefs: refs }, ctx)

    return { ctx, fetchMock }
  }
  const urlOf = (fetchMock: ReturnType<typeof vi.fn>): string => (fetchMock.mock.calls[0] as unknown as [string])[0]

  it('with a subresource the request goes to /call with `subresource=status`; without one the URL is exactly what it was', async () => {
    const withSub = { ...pause, target: { ...target, subresource: 'status' } } as WidgetAction
    const send = async (action: WidgetAction) => {
      const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') } as unknown as Response))
      vi.stubGlobal('fetch', fetchMock)
      await dispatchAction(action, { customPayload: webApp, resourcesRefs: refs }, makeCtx())

      return fetchMock.mock.calls.length === 0 ? undefined : urlOf(fetchMock)
    }
    const plain = await send(pause)
    expect(plain).toBe('http://sp/call?resource=webapps&apiVersion=composition.krateo.io%2Fv1-2-0&name=storefront&namespace=shop')
    expect(await send(withSub)).toBe(`${plain}&subresource=status`)
    expect(await send({ ...pause, target: { ...target, subresource: 'a/b' } })).toBeUndefined()
  })

  it('two rows of different kinds each send to their own object, with the ref\'s verb and payload', async () => {
    const first = await run(webApp)
    const second = await run(database)
    expect(urlOf(first.fetchMock)).toContain('resource=webapps&apiVersion=composition.krateo.io%2Fv1-2-0&name=storefront&namespace=shop')
    expect(urlOf(second.fetchMock)).toContain('resource=postgresdatabases&apiVersion=composition.krateo.io%2Fv1-0-3&name=orders-db&namespace=shop')
    const call = first.fetchMock.mock.calls[0] as unknown as [string, { method: string; body: string }]
    expect(call[1].method).toBe('PATCH')
    expect(JSON.parse(call[1].body)).toEqual({ spec: { paused: true } })
  })

  it('a row missing a field sends nothing and says so', async () => {
    const { ctx, fetchMock } = await run({ ...webApp, name: undefined })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledOnce()
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('the confirmation still gates it, and a declined one sends nothing', async () => {
    const { ctx, fetchMock } = await run(webApp, false)
    expect(ctx.confirm).toHaveBeenCalledOnce()
    expect(fetchMock).not.toHaveBeenCalled()
  })
})

describe('an action with a target and no ref', () => {
  const direct = { id: 'pause', payload: { spec: { paused: true } }, target: { ...target, verb: 'PATCH' }, type: 'rest' } as unknown as WidgetAction

  it('writes through the target alone: its verb, the action\'s own payload', async () => {
    const fetchMock = vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') } as unknown as Response))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction(direct, { customPayload: webApp, resourcesRefs: { items: [] } }, ctx)
    const call = fetchMock.mock.calls[0] as unknown as [string, { method: string; body: string }]
    expect(call[0]).toContain('resource=webapps&apiVersion=composition.krateo.io%2Fv1-2-0&name=storefront&namespace=shop')
    expect(call[1].method).toBe('PATCH')
    expect(JSON.parse(call[1].body)).toEqual({ spec: { paused: true } })
  })

  it('without a verb there is nothing to write with: nothing is sent', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction({ ...direct, target } as unknown as WidgetAction, { customPayload: webApp, resourcesRefs: { items: [] } }, ctx)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledOnce()
  })
})

describe('which rows are offered the action', () => {
  const actions = { rest: [pause] } as unknown as WidgetActions
  const read = (row: Record<string, unknown>) => (key: string) => row[key]

  it('a row that names its object gets it; one that does not, does not', () => {
    const rowActions = [{ actionId: 'pause', label: 'Pause' }]
    expect(visibleRowActions(rowActions, read(webApp), actions)).toHaveLength(1)
    expect(visibleRowActions(rowActions, read({ ...webApp, name: undefined }), actions)).toHaveLength(0)
    expect(visibleRowActions(rowActions, read({ ...webApp, name: ' ' }), actions)).toHaveLength(0)
  })

  it('an action with no target is offered on every row, as before', () => {
    const plain = { rest: [{ headers: [], id: 'pause', resourceRefId: 'pause-ref', type: 'rest' }] } as unknown as WidgetActions
    expect(visibleRowActions([{ actionId: 'pause', label: 'Pause' }], read({}), plain)).toHaveLength(1)
  })

  it('disabledWhenKey and disabledReason still apply to a row that is offered it', () => {
    const rowActions = [{ actionId: 'pause', disabledReason: 'Not yours', disabledWhenKey: 'locked', label: 'Pause' }]
    const [offered] = visibleRowActions(rowActions, read({ ...webApp, locked: 'true' }), actions)
    expect(offered.disabled).toBe(true)
    expect(offered.disabledReason).toBe('Not yours')
  })
})
