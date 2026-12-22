import { describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { evaluateExtras, handExtrasToPage } from './actionExtras'
import { dispatchAction, type ActionContext } from './useHandleActions'

// eslint-disable-next-line no-template-curly-in-string
const OK = '${ .response.ok }'
// eslint-disable-next-line no-template-curly-in-string
const REASON = '${ .response.reason }'

const makeCtx = (resolveJq: ActionContext['resolveJq']): ActionContext => ({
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
  setActionExtras: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const ref = { allowed: true, id: 'ref', path: '/call/probe', payload: {}, verb: 'POST' as const }
const answer = (status: number, body: unknown) => {
  vi.stubGlobal('fetch', vi.fn(() => Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)))
}
// jq stub: reads the field the expression names off the answer, as the real one would.
const jq: ActionContext['resolveJq'] = (expression, input) => {
  const { response } = input as { response: Record<string, unknown> }
  return Promise.resolve(expression === OK ? response.ok : response.reason)
}

const run = async (action: Record<string, unknown>) => {
  const ctx = makeCtx(jq)
  await dispatchAction(restAction(action), { resourcesRefs: { items: [ref] } }, ctx)
  return ctx
}

describe('evaluateExtras', () => {
  it('keeps plain text as written, evaluates a jq expression, and drops one that fails or is empty', async () => {
    const values = await evaluateExtras(
      // eslint-disable-next-line no-template-curly-in-string
      { failing: '${ boom }', fixed: 'checked', missing: '${ .nothing }', probeOk: OK },
      (expression) => {
        if (expression.includes('boom')) { return Promise.reject(new Error('jq')) }
        return Promise.resolve(expression === OK ? true : null)
      },
    )
    expect(values).toEqual({ fixed: 'checked', probeOk: true })
  })

  it('declares nothing, sets nothing; and a context with no page is not an error', async () => {
    const set = vi.fn()
    await handExtrasToPage(undefined, () => Promise.resolve(1), set)
    expect(set).not.toHaveBeenCalled()
    await expect(handExtrasToPage({ a: 'b' }, () => Promise.resolve(1), undefined)).resolves.toBeUndefined()
  })
})

describe('onSuccessSetExtras / onErrorSetExtras on a rest action', () => {
  it('a 2xx hands the page what the answer says, before the refetch', async () => {
    answer(200, { ok: true })
    const ctx = await run({ onErrorSetExtras: { probeReason: REASON }, onSuccessSetExtras: { probeOk: OK } })
    expect(ctx.setActionExtras).toHaveBeenCalledTimes(1)
    expect(ctx.setActionExtras).toHaveBeenCalledWith({ probeOk: true })
    const [setOrder] = (ctx.setActionExtras as ReturnType<typeof vi.fn>).mock.invocationCallOrder
    const [refetchOrder] = (ctx.invalidateQueries as ReturnType<typeof vi.fn>).mock.invocationCallOrder
    expect(setOrder).toBeLessThan(refetchOrder)
  })

  it('a refusal sets only the error extras, from the error body, and nothing from onSuccess', async () => {
    answer(400, { ok: false, reason: 'no such host' })
    const ctx = await run({ onErrorSetExtras: { probeOk: OK, probeReason: REASON }, onSuccessSetExtras: { probeOk: 'stale' } })
    expect(ctx.setActionExtras).toHaveBeenCalledTimes(1)
    expect(ctx.setActionExtras).toHaveBeenCalledWith({ probeOk: false, probeReason: 'no such host' })
  })

  it('an action that declares none sets none', async () => {
    answer(200, { ok: true })
    const ctx = await run({})
    expect(ctx.setActionExtras).not.toHaveBeenCalled()
  })
})
