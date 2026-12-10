/**
 * When a scalar write is refused, the dispatcher hands the form the 422's causes (and only then):
 * 422 Invalid with a non-empty `details.causes` is the form's to show; every other refusal keeps
 * today's single error notification.
 */
import { describe, expect, it, type Mock, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { causesOf } from './refusalCauses'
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

const postRef = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'POST' as const }
const refuseWith = (status: number, body: unknown) => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: false, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)))
}
const status = (code: number, reason: string, details?: unknown) => ({ code, details, kind: 'Status', message: 'refused', reason, status: 'Failure' })
const CAUSES = [{ field: 'spec.image', message: 'Required value', reason: 'FieldValueRequired' }]

const run = async (onRefused: Mock) => {
  const ctx = makeCtx()
  await dispatchAction(restAction(), { onRefused, resourcesRefs: { items: [postRef] } }, ctx)
  return ctx
}

describe('the refusal hand-over', () => {
  it('422 with causes: the form is called with them; it took over, so no toast', async () => {
    refuseWith(422, status(422, 'Invalid', { causes: CAUSES }))
    const onRefused = vi.fn(() => true)
    const ctx = await run(onRefused)
    // The Status's own sentence rides along as the second argument (the form's primary line).
    expect(onRefused).toHaveBeenCalledWith(CAUSES, 'refused')
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('422 with causes the form did not take: today\'s toast', async () => {
    refuseWith(422, status(422, 'Invalid', { causes: CAUSES }))
    const ctx = await run(vi.fn(() => false))
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['422 without details', 422, status(422, 'Invalid')],
    ['422 with empty causes', 422, status(422, 'Invalid', { causes: [] })],
    ['422 with only retryAfterSeconds', 422, status(422, 'Invalid', { retryAfterSeconds: 3 })],
    ['403', 403, status(403, 'Forbidden', { causes: CAUSES })],
    ['409', 409, status(409, 'AlreadyExists', { causes: CAUSES })],
    ['500', 500, status(500, 'InternalError', { causes: CAUSES })],
  ])('%s: the form is not called, today\'s toast', async (_name, code, body) => {
    refuseWith(code, body)
    const onRefused = vi.fn(() => true)
    const ctx = await run(onRefused)
    expect(onRefused).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('a caller with no form (no onRefused) keeps the toast on a 422 with causes', async () => {
    refuseWith(422, status(422, 'Invalid', { causes: CAUSES }))
    const ctx = makeCtx()
    await dispatchAction(restAction(), { resourcesRefs: { items: [postRef] } }, ctx)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })
})

describe('causesOf', () => {
  it('keeps well-formed causes and drops what is not one', () => {
    expect(causesOf({ details: { causes: [...CAUSES, null, 'x', { field: 'a' }, { message: 'm' }] } })).toEqual([...CAUSES, { field: '', message: 'm', reason: '' }])
  })
  it('is empty when details or causes are absent or not a list', () => {
    expect(causesOf({})).toEqual([])
    expect(causesOf({ details: {} })).toEqual([])
    expect(causesOf({ details: { causes: 'x' } })).toEqual([])
  })
})
