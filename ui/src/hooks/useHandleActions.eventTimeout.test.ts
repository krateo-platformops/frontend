/**
 * An action that waits for an event (`onEventNavigateTo`) and does not get it in time: the write was
 * accepted, only its confirmation is missing. A Form says so inline, beside the values it keeps
 * (ActionRuntime.onFailed); every other caller still gets the toast.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

const ctxOf = (): ActionContext => ({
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
  // The stream is open and says nothing: the event never comes.
  subscribeSse: () => () => undefined,
  supportsCallProvenance: () => Promise.resolve(false),
})

const refs: ResourcesRefs = { items: [{ allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' }] }
const accepted = (): Response => ({ ok: true, text: () => Promise.resolve('{"metadata":{"uid":"U"}}') } as unknown as Response)

const restOnEvent = (): WidgetAction => ({
  headers: [],
  id: 'a',
  onEventNavigateTo: { eventReason: 'Ready', url: '/done' },
  resourceRefId: 'ref',
  type: 'rest',
})

describe('dispatchAction — the awaited event does not come', () => {
  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllGlobals()
  })

  const timeOut = async (runtime: { onFailed?: (failure: unknown) => boolean }, action: WidgetAction = restOnEvent()) => {
    vi.useFakeTimers()
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(accepted())))
    const ctx = ctxOf()
    await dispatchAction(action, { resourcesRefs: refs, ...runtime }, ctx)
    await vi.advanceTimersByTimeAsync(30_000)
    return ctx
  }

  it('is the Form\'s to say, inline, when a Form takes failures over: no toast', async () => {
    const onFailed = vi.fn(() => true)
    const ctx = await timeOut({ onFailed })
    expect(onFailed).toHaveBeenCalledWith({ kind: 'event', message: 'Timeout waiting for event Ready', reason: 'Ready', seconds: 30 })
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('carries the action\'s own errorMessage as the advice', async () => {
    const onFailed = vi.fn(() => true)
    await timeOut({ onFailed }, { ...restOnEvent(), errorMessage: 'Ask the platform team.' } as WidgetAction)
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'event', note: 'Ask the platform team.' }))
  })

  it('is still a toast for a caller that shows no failure itself', async () => {
    const ctx = await timeOut({})
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: 'Timeout waiting for event Ready' }))
  })
})
