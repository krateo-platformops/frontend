import { afterEach, describe, expect, it, vi } from 'vitest'

import { resolveJqExpression } from '../utils/jq-expression'

import { restAction } from './__fixtures__/restAction'
import { dispatchAction, type ActionContext, type ActionRuntime } from './useHandleActions'

/** A write, or what it needs first, answered 401: the sign-in window opens, one sentence says nothing was saved, and nothing is repeated. */
const ENDED = { message: 'token expired', reason: 'Unauthorized' }
// eslint-disable-next-line no-template-curly-in-string
const VALUE = '${ .json.name }'

const reply = (status: number, body: unknown = {}) => ({ json: () => Promise.resolve(body), ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)
const answers = (...list: Response[]) => {
  const request = vi.fn()
  for (const one of list) { request.mockResolvedValueOnce(one) }
  vi.stubGlobal('fetch', request)
  return request
}
afterEach(() => { vi.unstubAllGlobals() })

const context = (over: Partial<ActionContext> = {}) => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'tok'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() },
  navigate: vi.fn(),
  notification: { error: vi.fn(), success: vi.fn(), warning: vi.fn() },
  onUnauthorized: vi.fn(),
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn(() => Promise.resolve('one')),
  setActionExtras: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
} as unknown as ActionContext)

const ref = (id: string) => ({ allowed: true, id, path: '/call?resource=things&namespace=ns', payload: {}, verb: 'POST' as const })
const resourcesRefs = { items: [ref('ref'), ref('other')] }
const run = async (action: Record<string, unknown>, runtime: Partial<ActionRuntime> = {}, ctx = context()) => {
  await dispatchAction(restAction(action), { resourcesRefs, ...runtime }, ctx)
  return ctx
}
const warned = (ctx: ActionContext) => (ctx.notification.warning as ReturnType<typeof vi.fn>).mock.calls.map(([call]) => (call as { description: string }).description)
const SENTENCE = 'Nothing was changed: your session had ended. Sign in, then press the button again.'

describe('a write answered 401', () => {
  it('one write: the window opens with the answer, the form is told, nothing is repeated', async () => {
    const request = answers(reply(401, ENDED))
    const onFailed = vi.fn(() => true)
    const ctx = await run({}, { onFailed, onSucceeded: vi.fn() })
    expect(ctx.onUnauthorized).toHaveBeenCalledExactlyOnceWith(ENDED)
    expect(onFailed).toHaveBeenCalledExactlyOnceWith({ kind: 'signed-out', message: 'the session had ended' })
    expect(request).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('any other refusal is as before', async () => {
    answers(reply(403, {}))
    const ctx = await run({})
    expect(ctx.onUnauthorized).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('nobody signed in: as before', async () => {
    answers(reply(401, ENDED))
    const ctx = await run({}, {}, context({ onUnauthorized: undefined }))
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('a set, at its first write: the one sentence, and the second write is not sent', async () => {
    const request = answers(reply(401, ENDED))
    const ctx = await run({ ops: [{ resourceRefId: 'ref' }, { resourceRefId: 'other' }] })
    expect(ctx.onUnauthorized).toHaveBeenCalledExactlyOnceWith(ENDED)
    expect(warned(ctx)).toEqual([SENTENCE])
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('a set, after a write was made: the report says what was made, then the window', async () => {
    const request = answers(reply(201, {}), reply(401, ENDED))
    const ctx = await run({ ops: [{ resourceRefId: 'ref' }, { resourceRefId: 'other' }] })
    expect(ctx.onUnauthorized).toHaveBeenCalledExactlyOnceWith(ENDED)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ message: 'The change was only partly made' }))
    expect(warned(ctx)).toEqual([])
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('one write for each element of a list', async () => {
    const request = answers(reply(401, ENDED))
    const ctx = await run({ fanOutPath: 'names' }, { customPayload: { names: ['a', 'b'] } })
    expect(ctx.onUnauthorized).toHaveBeenCalledExactlyOnceWith(ENDED)
    expect(warned(ctx)).toEqual([SENTENCE])
    expect(request).toHaveBeenCalledTimes(1)
  })
})

describe('what the write needs first is answered 401', () => {
  it('the read before asking: no confirmation, nothing sent', async () => {
    const request = answers(reply(401, ENDED))
    const ctx = await run({ readFirst: { mustHold: [], reads: [{ name: 'fresh', path: '/call?resource=fresh' }] } })
    expect(ctx.onUnauthorized).toHaveBeenCalledExactlyOnceWith(ENDED)
    expect(warned(ctx)).toEqual([SENTENCE])
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['a value of the body', { payloadToOverride: [{ name: 'spec.name', value: VALUE }] }],
    ['the condition of a write of a set', { ops: [{ resourceRefId: 'ref', when: VALUE }] }],
  ])('%s, worked out on the server', async (_what, action) => {
    const request = answers(reply(401, ENDED))
    const ctx = context({ resolveJq: (expression, values) => resolveJqExpression('http://sp/jq', expression, values, fetch) })
    await run(action, { customPayload: {} }, ctx)
    expect(ctx.onUnauthorized).toHaveBeenCalledExactlyOnceWith(ENDED)
    expect(warned(ctx)).toEqual([SENTENCE])
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(request).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })
})
