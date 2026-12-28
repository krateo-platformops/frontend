/**
 * A failing `/jq` while an action builds its body stops the action: nothing is confirmed or sent, the person is told so
 * (a keyed message), and the button stops loading. Display texts (success, error, loading) only describe an outcome, so
 * a failing template falls back to the default text and never turns a success into an error.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest'

import { t } from '../i18n'
import type { ResourcesRefs, WidgetAction } from '../types/Widget'
import { JqEvaluationError } from '../utils/jq-expression'

import { dispatchAction, type ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }

const makeCtx = (over: Partial<ActionContext> = {}): ActionContext => ({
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
  ...over,
})

const failing = (): ActionContext['resolveJq'] => vi.fn(() => Promise.reject(new JqEvaluationError('x', new Error('503'))))
const ref = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }
const ref2 = { allowed: true, id: 'ref2', path: '/api/y', payload: {}, verb: 'POST' as const }
const refs = (items: ResourcesRefs['items']): ResourcesRefs => ({ items })
const ok = (body: string): Response => ({ ok: true, text: () => Promise.resolve(body) } as unknown as Response)
const named = [{ name: 'metadata.name', value: '${ .json.name }' }]

const single: RestAction = { headers: [], id: 'a', payloadToOverride: named, resourceRefId: 'ref', type: 'rest' }
const fanOut: RestAction = { ...single, fanOutPath: 'items' }
const ops: RestAction = { headers: [], id: 'a', ops: [{ payloadToOverride: named, resourceRefId: 'ref' }, { payloadToOverride: named, resourceRefId: 'ref2' }], resourceRefId: 'ref', type: 'rest' }
const values = { items: ['a', 'b'], name: 'n' }

describe('a failing /jq while the body is built', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it.each([['a single write', single], ['a fan-out', fanOut], ['ordered ops', ops]] as const)('%s: no write, no confirmation, a keyed notice, loading ends', async (_name, action) => {
    const fetchMock = vi.fn(() => Promise.resolve(ok('{}')))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: failing() })

    await dispatchAction({ ...action, loading: { display: true } }, { customPayload: values, resourcesRefs: refs([ref, ref2]) }, ctx)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.jq-failed.description'), message: t('app.common.actions.jq-failed.title') }))
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('a navigate path that cannot be worked out does not navigate, and says so', async () => {
    const ctx = makeCtx({ resolveJq: failing() })
    await dispatchAction({ id: 'n', path: '${ .widget.x }', type: 'navigate' }, { resourcesRefs: refs([]) }, ctx)
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.jq-failed.navigate'), message: t('app.common.actions.jq-failed.navigate-title') }))
  })
})

describe('a failing display template after the write', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('a successful write still reports success, with the default text', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(ok('{"metadata":{"name":"n","namespace":"ns"}}'))))
    const ctx = makeCtx({ resolveJq: failing() })
    await dispatchAction({ headers: [], id: 'a', resourceRefId: 'ref', successMessage: '${ .response.x }', type: 'rest' }, { resourcesRefs: refs([ref]) }, ctx)
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.notification.success).toHaveBeenCalledWith(expect.objectContaining({ description: 'Successfully created n in ns' }))
  })

  it('a success redirect that cannot be worked out: a warning that says the write was received, never "Nothing was sent"', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(ok('{"metadata":{"name":"n","namespace":"ns"}}'))))
    const ctx = makeCtx({ resolveJq: failing() })
    await dispatchAction({ headers: [], id: 'a', onSuccessNavigateTo: '${ .response.x }', resourceRefId: 'ref', type: 'rest' }, { resourcesRefs: refs([ref]) }, ctx)
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.jq-failed.next-description'), message: t('app.common.actions.jq-failed.next-title') }))
    const said = JSON.stringify([(ctx.notification.warning as Mock).mock.calls, (ctx.notification.success as Mock).mock.calls, (ctx.notification.error as Mock).mock.calls])
    expect(said).not.toContain(t('app.common.actions.jq-failed.title'))
    // The host was closed by the write and stays closed: nothing reopens it.
    expect(ctx.closeDrawer).toHaveBeenCalled()
    expect(ctx.openDrawer).not.toHaveBeenCalled()
    expect(ctx.openModal).not.toHaveBeenCalled()
  })
})

describe('a real empty result is still a value', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('an expression that evaluates to "" is sent as ""', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(ok('{}')))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: vi.fn(() => Promise.resolve('')) })
    // Not an object's name: a write whose computed name is empty is stopped (missingValue.ts), whatever else is.
    const note: RestAction = { ...single, payloadToOverride: [{ name: 'spec.note', value: '${ .json.name }' }] }
    await dispatchAction(note, { customPayload: values, resourcesRefs: refs([ref]) }, ctx)
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })
})
