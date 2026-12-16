/**
 * `verify` on a rest action: a 2xx whose response does not show the change is a warning, not a success.
 * The jq answer is stubbed: evaluating it is snowplow's job.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { type ActionContext, dispatchAction } from './useHandleActions'

// What snowplow's /jq answers, per expression, for the tests below.
let verdict: () => unknown = () => true
const resolveJq = (expr: string): Promise<unknown> => (expr.includes('MESSAGE') ? Promise.resolve('Nothing changed') : Promise.resolve().then(verdict))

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
  resolveJq: vi.fn(resolveJq),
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

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

// eslint-disable-next-line no-template-curly-in-string
const MESSAGE_EXPR = '${ "MESSAGE" }'
// eslint-disable-next-line no-template-curly-in-string
const VERIFY = '${ .response.spec.disabled == true }'

const failing = (): never => {
  throw new Error('jq: compile error')
}

describe('a write with verify', () => {
  it('true: the success toast and the success follow-ups', async () => {
    answer(200, {})
    verdict = () => true
    const { ctx, onSucceeded } = await run({ onSuccessNavigateTo: '/done', verify: VERIFY })
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).not.toHaveBeenCalled()
    expect(onSucceeded).toHaveBeenCalled()
    expect(ctx.navigate).toHaveBeenCalledWith('/done')
  })

  it('the expression sees the response the server answered', async () => {
    answer(200, { spec: { disabled: true } })
    verdict = () => true
    const { ctx } = await run({ verify: VERIFY })
    const [expression, input] = (ctx.resolveJq as ReturnType<typeof vi.fn>).mock.calls[0] as [string, { response: unknown }]
    expect(expression).toBe(VERIFY)
    expect(input.response).toEqual({ spec: { disabled: true } })
  })

  it.each([
    ['false', () => false],
    ['an absent field (null)', () => null],
    ['a non-boolean', () => 'true'],
    ['a number', () => 1],
    ['an expression that fails', failing],
  ])('%s: a warning with the verifyFailed message, no success toast, no follow-ups, the refetch still runs', async (_name, result) => {
    answer(200, { spec: {} })
    verdict = result
    vi.spyOn(console, 'error').mockImplementation(() => undefined)

    const { ctx, onSucceeded } = await run({ onSuccessNavigateTo: '/done', verify: VERIFY, verifyFailedMessage: MESSAGE_EXPR })
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: 'Nothing changed' }))
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(onSucceeded).not.toHaveBeenCalled()
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.invalidateQueries).toHaveBeenCalled()
  })

  it('with no message set, the generic text', async () => {
    answer(200, {})
    verdict = () => false
    const { ctx } = await run({ verify: VERIFY })
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: 'The server accepted the request, but the change did not take effect.' }))
  })

  it('text that is not a jq expression never passes', async () => {
    answer(200, {})
    const { ctx } = await run({ verify: 'true' })
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
    expect(ctx.notification.success).not.toHaveBeenCalled()
  })

  it('no verify: unchanged, the success toast, and no expression is evaluated', async () => {
    answer(200, {})
    const { ctx, onSucceeded } = await run({})
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).not.toHaveBeenCalled()
    expect(onSucceeded).toHaveBeenCalled()
    expect(ctx.resolveJq).not.toHaveBeenCalled()
  })

  it('a non-2xx: the error path as ever, verify is not consulted', async () => {
    answer(500, { code: 500, kind: 'Status', message: 'boom', reason: 'InternalError', status: 'Failure' })
    const { ctx, onSucceeded } = await run({ verify: VERIFY })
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
    const { ctx } = await run({ verify: VERIFY, ...extra })
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(fetch).not.toHaveBeenCalled()
  })
})
