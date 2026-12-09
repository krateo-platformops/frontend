// @vitest-environment jsdom
/**
 * A write that succeeds closes the container hosting the Form that sent it — the Modal when inside one,
 * the Drawer otherwise — and a refused write closes nothing, so the error stays beside the form.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

const makeCtx = (over: Partial<ActionContext> = {}): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  closeModal: vi.fn(),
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

const refs: ResourcesRefs = { items: [{ allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }] }
const submit: WidgetAction = { headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }
const reply = (ok: boolean, body: string): Response => ({ ok, status: ok ? 201 : 500, text: () => Promise.resolve(body) } as unknown as Response)
const ok = () => vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(reply(true, '{"metadata":{"name":"x","namespace":"ns"}}'))))

afterEach(() => { vi.unstubAllGlobals() })

describe('what a finished write closes', () => {
  it('inside a Modal: closes the Modal and leaves the Drawer alone', async () => {
    ok()
    const ctx = makeCtx({ insideModal: true })
    await dispatchAction(submit, { resourcesRefs: refs }, ctx)
    expect(ctx.closeModal).toHaveBeenCalledTimes(1)
    expect(ctx.closeDrawer).not.toHaveBeenCalled()
  })

  it('inside a Modal, a refused write keeps it open', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(reply(false, '{"status":"Failure","reason":"Forbidden"}'))))
    const ctx = makeCtx({ insideModal: true })
    await dispatchAction(submit, { resourcesRefs: refs }, ctx)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(ctx.closeModal).not.toHaveBeenCalled()
    expect(ctx.closeDrawer).not.toHaveBeenCalled()
  })

  it('inside a Drawer (or inline): unchanged, closeDrawer and never the Modal', async () => {
    ok()
    const ctx = makeCtx({ insideModal: false })
    await dispatchAction(submit, { resourcesRefs: refs }, ctx)
    expect(ctx.closeDrawer).toHaveBeenCalledTimes(1)
    expect(ctx.closeModal).not.toHaveBeenCalled()
  })

  it('inside a Drawer: the save closes it and says so in a success toast, not an error', async () => {
    ok()
    const ctx = makeCtx({ insideModal: false })
    await dispatchAction(submit, { resourcesRefs: refs }, ctx)
    expect(ctx.closeDrawer).toHaveBeenCalledTimes(1)
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })
})
