/**
 * `verify` on a rest action: a 2xx whose response does not show the change is a warning, not a success.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { verifyOutcome } from './actionVerify'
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

const patchRef = { allowed: true, id: 'ref', path: '/api/x', payload: {}, verb: 'PATCH' as const }
const answer = (status: number, body: unknown) => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)))
}
const run = async (action: Record<string, unknown>, onSucceeded = vi.fn()) => {
  const ctx = makeCtx()
  await dispatchAction(restAction({ successMessage: 'Done', ...action }), { onSucceeded, resourcesRefs: { items: [patchRef] } }, ctx)
  return { ctx, onSucceeded }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('verifyOutcome', () => {
  it('equals: ok when deep-equal, failed otherwise, failed when the path is missing', () => {
    expect(verifyOutcome({ equals: true, path: 'spec.disabled' }, { spec: { disabled: true } })).toBe('ok')
    expect(verifyOutcome({ equals: { a: [1] }, path: 'spec.x' }, { spec: { x: { a: [1] } } })).toBe('ok')
    expect(verifyOutcome({ equals: true, path: 'spec.disabled' }, { spec: { disabled: false } })).toBe('failed')
    expect(verifyOutcome({ equals: true, path: 'spec.disabled' }, { spec: {} })).toBe('failed')
    expect(verifyOutcome({ equals: null, path: 'spec.gone' }, {})).toBe('failed')
  })

  it('notEquals: ok when missing or different, failed when equal', () => {
    expect(verifyOutcome({ notEquals: true, path: 'spec.disabled' }, { spec: {} })).toBe('ok')
    expect(verifyOutcome({ notEquals: true, path: 'spec.disabled' }, { spec: { disabled: false } })).toBe('ok')
    expect(verifyOutcome({ notEquals: true, path: 'spec.disabled' }, { spec: { disabled: true } })).toBe('failed')
  })

  it('reads array elements by number and never walks into a non-object', () => {
    expect(verifyOutcome({ equals: 'True', path: 'status.conditions.0.status' }, { status: { conditions: [{ status: 'True' }] } })).toBe('ok')
    expect(verifyOutcome({ equals: 1, path: 'a.b' }, { a: 5 })).toBe('failed')
    expect(verifyOutcome({ notEquals: 1, path: 'a.b' }, { a: 'x' })).toBe('ok')
  })

  it('exactly one of equals and notEquals: both, or neither, is invalid', () => {
    expect(verifyOutcome({ equals: 1, notEquals: 2, path: 'a' }, { a: 1 })).toBe('invalid')
    expect(verifyOutcome({ path: 'a' }, { a: 1 })).toBe('invalid')
    expect(verifyOutcome({ equals: 1, path: '' }, { a: 1 })).toBe('invalid')
    // An explicit `equals: undefined` is not a value either way: the key is what counts.
    expect(verifyOutcome({ equals: undefined, path: 'a' }, {})).toBe('failed')
  })
})

describe('a write with verify', () => {
  it('equal: the success toast, the success follow-ups', async () => {
    answer(200, { spec: { disabled: true } })
    const { ctx, onSucceeded } = await run({ onSuccessNavigateTo: '/done', verify: { equals: true, path: 'spec.disabled' } })
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).not.toHaveBeenCalled()
    expect(onSucceeded).toHaveBeenCalled()
    expect(ctx.navigate).toHaveBeenCalledWith('/done')
  })

  it('not equal: a warning with the verifyFailed message, no success toast, no follow-ups, the refetch still runs', async () => {
    answer(200, { spec: {} })
    const { ctx, onSucceeded } = await run({ onSuccessNavigateTo: '/done', verify: { equals: true, path: 'spec.disabled' }, verifyFailedMessage: 'Nothing changed' })
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: 'Nothing changed' }))
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(onSucceeded).not.toHaveBeenCalled()
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.invalidateQueries).toHaveBeenCalled()
  })

  it('a path that is missing counts as not equal; with no message, the generic text', async () => {
    answer(200, { metadata: { name: 'x' } })
    const { ctx } = await run({ verify: { equals: 'a', path: 'spec.nope' } })
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: 'The server accepted the request, but the change did not take effect.' }))
    expect(ctx.notification.success).not.toHaveBeenCalled()
  })

  it('a verifyFailed message may be a jq expression, like successMessage', async () => {
    answer(200, {})
    // eslint-disable-next-line no-template-curly-in-string
    const { ctx } = await run({ verify: { equals: 1, path: 'a' }, verifyFailedMessage: '${ .x }' })
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: expect.stringContaining('jq:') as string }))
  })

  it('notEquals passes when the field is removed', async () => {
    answer(200, { spec: {} })
    const { ctx } = await run({ verify: { notEquals: true, path: 'spec.disabled' } })
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).not.toHaveBeenCalled()
  })

  it('both equals and notEquals: the check cannot be made, so it is reported as failed', async () => {
    answer(200, { a: 1 })
    const { ctx } = await run({ verify: { equals: 1, notEquals: 2, path: 'a' } })
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
    expect(ctx.notification.success).not.toHaveBeenCalled()
  })

  it('no verify: unchanged, the success toast', async () => {
    answer(200, {})
    const { ctx, onSucceeded } = await run({})
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).not.toHaveBeenCalled()
    expect(onSucceeded).toHaveBeenCalled()
  })

  it('a non-2xx: the error path as ever, verify is not consulted', async () => {
    answer(500, { code: 500, kind: 'Status', message: 'boom', reason: 'InternalError', status: 'Failure' })
    const { ctx, onSucceeded } = await run({ verify: { equals: true, path: 'spec.disabled' } })
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).not.toHaveBeenCalled()
    expect(onSucceeded).not.toHaveBeenCalled()
  })

  it.each([
    ['ops', { ops: [{ resourceRefId: 'ref' }] }],
    ['fanOutPath', { fanOutPath: 'items' }],
    ['onEventNavigateTo', { onEventNavigateTo: { eventReason: 'Ready', url: '/x' } }],
  ])('with %s it is refused before anything is sent', async (_name, extra) => {
    answer(200, {})
    const { ctx } = await run({ verify: { equals: true, path: 'a' }, ...extra })
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(fetch).not.toHaveBeenCalled()
  })
})
