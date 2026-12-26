/**
 * A Form's submit that fails for any reason other than field causes is handed to the form
 * (`onFailed`), which shows it inline above its action bar instead of a toast. Only the Form passes
 * `onFailed`: a Button, a row action or an agent keeps today's single error notification.
 */
import { describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import type { ActionFailure } from './actionFailure'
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
const body = (code: number, reason: string, message = 'refused') => ({ code, kind: 'Status', message, reason, status: 'Failure' })
const dispatch = async (runtime: Parameters<typeof dispatchAction>[1]) => {
  const ctx = makeCtx()
  await dispatchAction(restAction(), runtime, ctx)
  return ctx
}

describe('a submit that failed, handed to the form that sent it', () => {
  it.each([
    [403, 'Forbidden'],
    [404, 'NotFound'],
    [409, 'AlreadyExists'],
    [500, 'InternalError'],
    [503, 'ServiceUnavailable'],
  ])('%s: the form is called with the status, reason and message; it took over, so no toast', async (code, reason) => {
    refuseWith(code, body(code, reason, 'the server said no'))
    const onFailed = vi.fn((_failure: ActionFailure) => true)
    const ctx = await dispatch({ onFailed, resourcesRefs: { items: [postRef] } })
    expect(onFailed).toHaveBeenCalledWith({ kind: 'http', message: 'the server said no', reason, status: code })
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('a 422 without causes is handed over as a failure too', async () => {
    refuseWith(422, body(422, 'Invalid'))
    const onFailed = vi.fn(() => true)
    const ctx = await dispatch({ onFailed, resourcesRefs: { items: [postRef] } })
    expect(onFailed).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('a 422 with causes goes to onRefused, not onFailed', async () => {
    refuseWith(422, { ...body(422, 'Invalid'), details: { causes: [{ field: 'spec.a', message: 'Required value', reason: 'FieldValueRequired' }] } })
    const onFailed = vi.fn(() => true)
    const onRefused = vi.fn(() => true)
    await dispatch({ onFailed, onRefused, resourcesRefs: { items: [postRef] } })
    expect(onRefused).toHaveBeenCalledTimes(1)
    expect(onFailed).not.toHaveBeenCalled()
  })

  it('a form that does not take it over leaves today\'s toast', async () => {
    refuseWith(500, body(500, 'InternalError'))
    const ctx = await dispatch({ onFailed: vi.fn(() => false), resourcesRefs: { items: [postRef] } })
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('a lost connection is handed over as a network failure, not a timeout', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    const onFailed = vi.fn((_failure: ActionFailure) => true)
    const ctx = await dispatch({ onFailed, resourcesRefs: { items: [postRef] } })
    expect(onFailed).toHaveBeenCalledWith({ kind: 'network', message: 'Failed to fetch', reason: 'TypeError', timeout: false })
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('a timed-out request is handed over as a timeout', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new DOMException('The request timed out', 'TimeoutError'))))
    const onFailed = vi.fn((_failure: ActionFailure) => true)
    await dispatch({ onFailed, resourcesRefs: { items: [postRef] } })
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'network', reason: 'TimeoutError', timeout: true }))
  })

  it('something thrown that is not the request (a defect of ours) keeps its toast', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('{}') } as unknown as Response)))
    const ctx = makeCtx()
    ctx.invalidateQueries = vi.fn(() => Promise.reject(new TypeError('a bug')))
    const onFailed = vi.fn(() => true)
    await dispatchAction(restAction(), { onFailed, resourcesRefs: { items: [postRef] } }, ctx)
    expect(onFailed).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })
})

describe('everything but a Form submit is unchanged: it still toasts', () => {
  it.each([
    ['403', 403, body(403, 'Forbidden')],
    ['404', 404, body(404, 'NotFound')],
    ['409', 409, body(409, 'AlreadyExists')],
    ['500', 500, body(500, 'InternalError')],
    ['422 without causes', 422, body(422, 'Invalid')],
  ])('a Button (no onFailed) on a %s', async (_name, code, answer) => {
    refuseWith(code, answer)
    const ctx = await dispatch({ resourcesRefs: { items: [postRef] } })
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    const [[toast]] = vi.mocked(ctx.notification.error).mock.calls
    // Where it appears is ToastHost's one setting, never the call's.
    expect(toast).not.toHaveProperty('placement')
    // The status and its words sit behind the toast's Details (refusalToast.tsx); the element carries them as props.
    expect(JSON.stringify(toast.description)).toContain(`${code} - ${answer.reason}`)
  })

  it('a 403 on a write whose target is known names the resource and the namespace', async () => {
    refuseWith(403, body(403, 'Forbidden'))
    const ref = { ...postRef, path: '/call?resource=deployments&apiVersion=apps/v1&namespace=krateo-system', verb: 'PATCH' as const }
    const ctx = await dispatch({ resourcesRefs: { items: [ref] } })
    const [[toast]] = vi.mocked(ctx.notification.error).mock.calls
    expect(JSON.stringify(toast.description)).toContain('You do not have permission to change deployments in krateo-system. Ask an administrator for access.')
  })

  it('a Button on a lost connection', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))))
    const ctx = await dispatch({ resourcesRefs: { items: [postRef] } })
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })
})
