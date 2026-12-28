/**
 * An `ops` set with nothing to run is the author's mistake, and the person who pressed the button can do nothing with the
 * technical sentence about it: they read that the button is not set up correctly and that nothing changed, and the
 * technical sentence goes to the console for the author. Nothing is sent.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }

const makeCtx = (): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { error: vi.fn(), success: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn((expression: string) => Promise.resolve(expression)),
  setActionExtras: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const emptyOps = { headers: [], id: 'a1', ops: [], resourceRefId: 'create', type: 'rest' } as unknown as RestAction
const POST_REF = { allowed: true, id: 'create', path: '/call?apiVersion=v1&resource=configmaps', payload: {}, verb: 'POST' as const }
const refs: ResourcesRefs = { items: [POST_REF] }
const GET_REF = { allowed: true, id: 'read', path: '/call?apiVersion=v1&resource=configmaps', payload: {}, verb: 'GET' as const }
// The action's own ref is there (the dispatcher checks it first); the entry of `ops` is what names another.
const oneOp = (over: Record<string, unknown>, refId = 'create', actionRef = refId === 'nowhere' ? 'create' : refId) => ({ headers: [], id: 'a2', ops: [{ payload: { kind: 'ConfigMap' }, resourceRefId: refId }], resourceRefId: actionRef, type: 'rest', ...over }) as unknown as RestAction
const SENTENCE = 'This button isn’t set up correctly, so nothing was changed. Tell your administrator.'

describe('an ops set with nothing in it', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('tells the person the button is not set up, sends nothing, and keeps the technical sentence for the console', async () => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const ctx = makeCtx()

    await dispatchAction(emptyOps, { customPayload: {}, resourcesRefs: refs }, ctx)

    const toast = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string }
    expect(toast.description).toBe('This button isn’t set up correctly, so nothing was changed. Tell your administrator.')
    expect(toast.description).not.toContain('ops')
    expect(consoleError.mock.calls.join(' ')).toContain('A multi-op action requires a non-empty `ops` array.')
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenCalledWith(false)
  })

  it.each([
    ['ops together with fanOutPath', oneOp({ fanOutPath: 'subjects' }), [POST_REF], /cannot also set `fanOutPath`/],
    ['ops together with onEventNavigateTo', oneOp({ onEventNavigateTo: { eventReason: 'Ready', url: '/x' } }), [POST_REF], /does not support "onEventNavigateTo"/],
    ['an op naming a ref that is not there', oneOp({}, 'nowhere'), [POST_REF], /nowhere/],
    ['an op naming a ref that does not write', oneOp({}, 'read'), [GET_REF], /requires mutating resource refs/],
  ] as Array<[string, RestAction, Array<typeof POST_REF | typeof GET_REF>, RegExp]>)('%s: the same sentence for the person, the technical one in the console', async (_name, action, items, technical) => {
    const fetchMock = vi.fn()
    vi.stubGlobal('fetch', fetchMock)
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const ctx = makeCtx()

    await dispatchAction(action, { customPayload: {}, resourcesRefs: { items } }, ctx)

    const toast = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string }
    expect(toast.description).toBe(SENTENCE)
    expect(consoleError.mock.calls.join(' ')).toMatch(technical)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('a `when` that cannot be evaluated keeps its own sentence: it is read by a request that can fail for other reasons', async () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const ctx = { ...makeCtx(), resolveJq: vi.fn(() => Promise.reject(new Error('network'))) }
    const action = { headers: [], id: 'a3', ops: [{ payload: {}, resourceRefId: 'create', when: `\${ .json.x }` }], resourceRefId: 'create', type: 'rest' } as unknown as RestAction

    await dispatchAction(action, { customPayload: {}, resourcesRefs: { items: [POST_REF] } }, ctx)

    const toast = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string }
    expect(toast.description).toContain('could not be evaluated')
    expect(toast.description).not.toBe(SENTENCE)
    expect(consoleError).not.toHaveBeenCalled()
  })

  describe('a fan-out', () => {
    const NOTHING = 'Nothing was sent, because the list is empty. Choose at least one entry.'
    const fan = (over: Record<string, unknown>, refId = 'create') => ({ fanOutPath: 'clusters', headers: [], id: 'a4', payload: { kind: 'ConfigMap' }, resourceRefId: refId, type: 'rest', ...over }) as unknown as RestAction
    const run = async (action: RestAction, items: Array<typeof POST_REF | typeof GET_REF>, values: Record<string, unknown>) => {
      const fetchMock = vi.fn()
      vi.stubGlobal('fetch', fetchMock)
      const consoleError = vi.spyOn(console, 'error').mockImplementation(() => undefined)
      const ctx = makeCtx()
      await dispatchAction(action, { customPayload: values, resourcesRefs: { items } }, ctx)
      const toast = (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string }

      return { consoleText: consoleError.mock.calls.join(' '), description: toast.description, sent: fetchMock.mock.calls.length }
    }

    it('with onEventNavigateTo is a set-up error: the common sentence, the technical one in the console', async () => {
      const out = await run(fan({ onEventNavigateTo: { eventReason: 'Ready', url: '/x' } }), [POST_REF], { clusters: ['a'] })
      expect(out.description).toBe(SENTENCE)
      expect(out.consoleText).toMatch(/does not support "onEventNavigateTo"/)
      expect(out.sent).toBe(0)
    })

    it('on a ref that does not write is a set-up error', async () => {
      const out = await run(fan({}, 'read'), [GET_REF], { clusters: ['a'] })
      expect(out.description).toBe(SENTENCE)
      expect(out.consoleText).toMatch(/requires a mutating resource ref/)
      expect(out.sent).toBe(0)
    })

    it.each([
      ['an empty list', { clusters: [] }],
      ['a list the person never filled', {}],
    ])('with %s says nothing was sent and to choose one, with the field named in the console', async (_name, values) => {
      const out = await run(fan({}), [POST_REF], values)
      expect(out.description).toBe(NOTHING)
      expect(out.consoleText).toContain('clusters')
      expect(out.sent).toBe(0)
    })

    it('inside an entry of ops says the same plain sentence', async () => {
      const action = { headers: [], id: 'a5', ops: [{ fanOutPath: 'clusters', payload: {}, resourceRefId: 'create' }], resourceRefId: 'create', type: 'rest' } as unknown as RestAction
      const out = await run(action, [POST_REF], {})
      expect(out.description).toBe(NOTHING)
      expect(out.consoleText).toContain('clusters')
      expect(out.sent).toBe(0)
    })
  })
})
