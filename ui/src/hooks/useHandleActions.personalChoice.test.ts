/**
 * `rest[].confirmAgentOnly` and `rest[].undo`: a write to the person's own preferences.
 *
 * The write confirmation is the gate every POST, PUT, PATCH and DELETE goes through. A write the
 * person chose on the page themselves (their own saved layout) may skip it; the same action pressed
 * by an agent may not. The undo of such a write rides in the success toast and is a write of its own.
 */
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest'

import type { ResourcesRefs } from '../types/Widget'

import { restAction } from './__fixtures__/restAction'
import { dispatchAction, type ActionContext } from './useHandleActions'

const makeCtx = (over: Partial<ActionContext> = {}): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { destroy: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn((expr: string) => Promise.resolve(`jq:${expr}`)),
  setLoading: vi.fn(),
  subscribeSse: () => () => undefined,
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

const refs: ResourcesRefs = { items: [{ allowed: true, id: 'ref', path: '/call?resource=configmaps&name=dashboard-x', payload: {}, verb: 'PATCH' }] }
const layout = (value: string) => ({ data: { 'layout.json': value } })
const ok = (_url?: string, _init?: RequestInit): Promise<Response> => Promise.resolve({ ok: true, text: () => Promise.resolve('{"metadata":{"name":"dashboard-x","namespace":"krateo-user-layouts"}}') } as unknown as Response)
type Fetch = Mock<typeof ok>

const bodies = (fetchMock: Fetch): unknown[] => fetchMock.mock.calls.map(([, init]) => JSON.parse(init?.body as string) as unknown)

describe('confirmAgentOnly', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('a person\'s own press writes with no confirmation', async () => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction(restAction({ confirmAgentOnly: true, payload: layout('new') }), { resourcesRefs: refs }, ctx)
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(bodies(fetchMock)).toEqual([layout('new')])
  })

  it('the same action pressed by an agent still asks, with the action\'s own words', async () => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    const confirmation = { message: 'Saved to your account.', okLabel: 'Allow', title: 'Agentiko wants to change your dashboard' }
    await dispatchAction(restAction({ confirmAgentOnly: true, confirmation, payload: layout('new') }), { origin: { actor: 'agent' }, resourcesRefs: refs }, ctx)
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    expect((ctx.confirm as Mock).mock.calls[0][1]).toEqual(confirmation)
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('an agent\'s declined confirmation writes nothing', async () => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ confirm: vi.fn(() => Promise.resolve(false)) })
    await dispatchAction(restAction({ confirmAgentOnly: true, payload: layout('new') }), { origin: { actor: 'agent' }, resourcesRefs: refs }, ctx)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('without the flag a person\'s press is gated, as every write is', async () => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction(restAction({ payload: layout('new') }), { resourcesRefs: refs }, ctx)
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
  })
})

describe('confirmAgentOnly — the audit record', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  const headerOf = async (origin?: { actor: 'agent' }) => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ provenanceEnabled: true, supportsCallProvenance: () => Promise.resolve(true) })
    await dispatchAction(restAction({ confirmAgentOnly: true, payload: layout('new') }), { origin, resourcesRefs: refs }, ctx)
    const value = (fetchMock.mock.calls[0][1]?.headers as Record<string, string>)['X-Krateo-Provenance']
    return JSON.parse(Buffer.from(value.replace(/^v1\./, ''), 'base64url').toString('utf8')) as Record<string, unknown>
  }

  it('a write nobody confirmed is audited, and asserts no confirmation', async () => {
    const provenance = await headerOf()
    expect(provenance.confirmedSet).toBeUndefined()
    expect(provenance.confirmationId).toBeUndefined()
  })

  it('an agent\'s write, confirmed by the person, asserts the confirmation', async () => {
    const provenance = await headerOf({ actor: 'agent' })
    expect(provenance.confirmedSet).toBeDefined()
    expect(provenance.confirmationId).toBeDefined()
  })
})

describe('undo', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  const undoable = () => restAction({
    confirmAgentOnly: true,
    payload: layout('new'),
    undo: { restore: [{ name: 'data["layout.json"]', value: 'old' }] },
  })

  /** The Undo button the success toast was given, rendered as the props of its element. */
  const undoOf = (ctx: ActionContext) => {
    const [[toast]] = (ctx.notification.success as unknown as Mock<(config: { actions?: { props: { onClick: () => void } }; duration?: number; key?: string }) => void>).mock.calls
    return toast
  }

  it('the success toast carries Undo, and not for an action with no undo', async () => {
    vi.stubGlobal('fetch', vi.fn<typeof ok>(ok))
    const ctx = makeCtx()
    await dispatchAction(undoable(), { resourcesRefs: refs }, ctx)
    expect(undoOf(ctx).actions?.props.onClick).toBeTypeOf('function')
    expect(undoOf(ctx).duration).toBe(10)

    const plain = makeCtx()
    await dispatchAction(restAction({ payload: layout('new') }), { resourcesRefs: refs }, plain)
    expect(undoOf(plain).actions).toBeUndefined()
  })

  it('Undo sends the same request again with the old value put back, and closes the toast', async () => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction(undoable(), { resourcesRefs: refs }, ctx)
    undoOf(ctx).actions?.props.onClick()
    await vi.waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    expect(bodies(fetchMock)).toEqual([layout('new'), layout('old')])
    expect(fetchMock.mock.calls.map(([url, init]) => [url, init?.method])).toEqual([
      ['http://sp/call?resource=configmaps&name=dashboard-x', 'PATCH'],
      ['http://sp/call?resource=configmaps&name=dashboard-x', 'PATCH'],
    ])
    expect(ctx.notification.destroy).toHaveBeenCalledWith(undoOf(ctx).key)
    // The undo's own toast is not undoable again.
    await vi.waitFor(() => { expect((ctx.notification.success as Mock).mock.calls).toHaveLength(2) })
    expect((ctx.notification.success as unknown as Mock<(config: { actions?: unknown }) => void>).mock.calls[1][0].actions).toBeUndefined()
  })

  it('Undo of an action that is not a personal choice asks for the confirmation too', async () => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction({ ...undoable(), confirmAgentOnly: undefined }, { resourcesRefs: refs }, ctx)
    undoOf(ctx).actions?.props.onClick()
    await vi.waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    expect(ctx.confirm).toHaveBeenCalledTimes(2)
  })

  it('Undo of an agent\'s action is pressed by the person, so it does not ask again', async () => {
    const fetchMock = vi.fn<typeof ok>(ok)
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()
    await dispatchAction(undoable(), { origin: { actor: 'agent' }, resourcesRefs: refs }, ctx)
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    undoOf(ctx).actions?.props.onClick()
    await vi.waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(2) })
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
  })
})
