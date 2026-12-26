/**
 * useHandleAction — the awaited event does not come: the write was accepted (2xx), nothing says it finished.
 * In the form that sent it the person is told THERE; anywhere else a notice that stays until it is closed.
 *
 * Same scaffolding as useHandleActions.dispatch.test.ts: a fully-mocked ActionContext and a fake session SSE client.
 */
import { afterEach, describe, expect, it, type Mock, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

const { fakeSubscribeSse, sseSubscriptions } = vi.hoisted(() => {
  const subscriptions = [] as { url: string; topic: string; onMessage: (raw: string) => void; closed: boolean }[]
  return {
    fakeSubscribeSse: (url: string, topic: string, subscriber: { onMessage: (raw: string) => void }) => {
      const entry = { closed: false, onMessage: subscriber.onMessage, topic, url }
      subscriptions.push(entry)
      return () => { entry.closed = true }
    },
    sseSubscriptions: subscriptions,
  }
})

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
  subscribeSse: fakeSubscribeSse,
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

const refs = (items: ResourcesRefs['items']): ResourcesRefs => ({ items })
const postRef = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }
const fakeResponse = (ok: boolean, body: string): Response => ({ ok, text: () => Promise.resolve(body) } as unknown as Response)
const emitSse = (data: unknown) => { sseSubscriptions.at(-1)?.onMessage(JSON.stringify(data)) }
const flush = () => new Promise((resolve) => { setTimeout(resolve, 0) })

const restOnEvent = (): WidgetAction => ({
  headers: [],
  id: 'a',
  onEventNavigateTo: { eventReason: 'Ready', url: '/done' },
  resourceRefId: 'ref',
  type: 'rest',
})

afterEach(() => {
  vi.unstubAllGlobals()
  sseSubscriptions.length = 0
})

describe('the awaited event does not come: accepted, not confirmed yet', () => {
  // The write went through (2xx) and the event never arrives. `timeout` is in seconds; a small one keeps the test short.
  const waitingFor = (seconds: number) => ({ ...restOnEvent(), onEventNavigateTo: { eventReason: 'Ready', timeout: seconds, url: '/done' } })
  const answered = () => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(fakeResponse(true, '{"metadata":{"uid":"U"}}'))))
  const outwait = (seconds: number) => new Promise((resolve) => { setTimeout(resolve, seconds * 1000 + 40) })

  it('in the form, still open where it was sent from, says it THERE with the real time limit, and shows no toast', async () => {
    answered()
    const ctx = makeCtx()
    const onFailed = vi.fn(() => true)
    await dispatchAction(waitingFor(0.02), { onFailed, resourcesRefs: refs([postRef]) }, ctx)
    await outwait(0.02)

    expect(onFailed).toHaveBeenCalledTimes(1)
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'unconfirmed', seconds: 0.02 }))
    expect(ctx.notification.warning).not.toHaveBeenCalled()
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenCalledWith(false)
  })

  it('after the form was left, a notice that STAYS until it is closed says it, with the limit and the title', async () => {
    answered()
    let captured: (() => void) | undefined
    const ctx = makeCtx({ registerCleanup: (fn) => { captured = fn } })
    const onFailed = vi.fn(() => true)
    await dispatchAction(waitingFor(0.02), { onFailed, resourcesRefs: refs([postRef]) }, ctx)
    captured?.()
    await outwait(0.02)

    expect(onFailed).not.toHaveBeenCalled()
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
    const [shown] = (ctx.notification.warning as unknown as Mock).mock.calls[0] as [{ description: string; duration: number; message: string }]
    expect(shown.message).toBe('Sent, but not confirmed yet')
    expect(shown.description).toBe('It was accepted, but no confirmation arrived within 0.02 seconds. It may still be getting ready: check its page before sending it again.')
    // 0 = antd keeps it until the person closes it
    expect(shown.duration).toBe(0)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('after the person went to another page, the same notice (the form is no longer in front of them)', async () => {
    answered()
    const location = { pathname: '/compositions/new' }
    vi.stubGlobal('window', { location })
    const ctx = makeCtx()
    const onFailed = vi.fn(() => true)
    await dispatchAction(waitingFor(0.02), { onFailed, resourcesRefs: refs([postRef]) }, ctx)
    location.pathname = '/elsewhere'
    await outwait(0.02)

    expect(onFailed).not.toHaveBeenCalled()
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
  })

  it('an action that is not a form\u2019s (no onFailed) gives the same lasting notice', async () => {
    answered()
    const ctx = makeCtx()
    await dispatchAction(waitingFor(0.02), { resourcesRefs: refs([postRef]) }, ctx)
    await outwait(0.02)

    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
    expect((ctx.notification.warning as unknown as Mock).mock.calls[0][0]).toMatchObject({ duration: 0, message: 'Sent, but not confirmed yet' })
  })

  it('the action\u2019s own errorMessage stays the body, in the form and in the notice', async () => {
    answered()
    const ctx = makeCtx()
    const onFailed = vi.fn(() => true)
    await dispatchAction({ ...waitingFor(0.02), errorMessage: 'The page is still being prepared.' } as WidgetAction, { onFailed, resourcesRefs: refs([postRef]) }, ctx)
    await outwait(0.02)

    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'unconfirmed', note: 'The page is still being prepared.' }))
  })

  it('CONTROL: when the event comes in time, nothing of this is said', async () => {
    answered()
    const ctx = makeCtx()
    const onFailed = vi.fn(() => true)
    await dispatchAction(waitingFor(5), { onFailed, resourcesRefs: refs([postRef]) }, ctx)
    emitSse({ involvedObject: { uid: 'U' }, reason: 'Ready' })
    await flush()

    expect(onFailed).not.toHaveBeenCalled()
    expect(ctx.notification.warning).not.toHaveBeenCalled()
    expect(ctx.navigate).toHaveBeenCalledWith('/done')
  })
})
