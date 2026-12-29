// @vitest-environment jsdom
/**
 * The step-up gate on a WRITE SET (runRestSet, which `ops` and `fanOutPath` ride): every op that matches the
 * platform's gated list needs a credential BEFORE anything is sent; a matching op carries it, the others keep the
 * session token; a refusal from the cluster enters the same flow and says honestly what was already written.
 */
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { GATED_ACTIONS_KEY, resetGatedActionsCache } from '../stepup/gatedActionsRead'
import { clearStepUpCredentials, holdCredential } from '../stepup/stepUpCredential'
import { decideGate, recheckGate } from '../stepup/stepUpGate'
import { dismissStepUpNotice, getStepUpNotice } from '../stepup/stepUpNotice'
import { signIn } from '../stepup/testSupport'
import type { StepUpGate } from '../stepup/useStepUpGate'
import type { ResourcesRefs } from '../types/Widget'
import { SessionEndedError } from '../utils/sessionEndedError'

import { restAction } from './__fixtures__/restAction'
import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'
import { dispatchAction, type ActionContext } from './useHandleActions'

const gated = [{ acr: 'gold', capability: 'access-request.decide', label: 'Approving an access request', match: { group: 'identity.example.com', resource: 'accessrequests', verbs: ['patch'] } }]
const gatedPath = '/call?resource=accessrequests&apiVersion=identity.example.com%2Fv1alpha1&name=req-1&namespace=team-a'
const plainPath = '/call?resource=configmaps&apiVersion=v1&name=audit&namespace=team-a'
const SET: WriteOp[] = [
  { path: plainPath, payload: { data: { note: 'x' } }, verb: 'PATCH' },
  { path: gatedPath, payload: { spec: { decision: 'approved' } }, verb: 'PATCH' },
]
const PLAIN_SET: WriteOp[] = [SET[0], { path: '/call?resource=configmaps&apiVersion=v1&name=other&namespace=team-a', payload: {}, verb: 'PATCH' }]

const response = (status: number, body: unknown) => Promise.resolve({ json: () => Promise.resolve(body), ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)
const demand = { kind: 'Status', message: 'krateo:step-up-required acr=gold capability=access-request.decide; Approving an access request', reason: 'Forbidden' }

const stepUpFor = (require = vi.fn(() => Promise.resolve())): StepUpGate & { require: Mock } => ({
  decide: (method, url, resumedAcr) => decideGate({ apiBaseUrl: 'http://sp', gatedPath: '/call?gated', getAccessToken: () => 'session-token' }, method, url, resumedAcr),
  recheck: recheckGate,
  require,
})

const makeCtx = (over: Partial<RunRestSetContext> = {}): RunRestSetContext => ({
  apiBaseUrl: 'http://sp',
  confirm: vi.fn(() => Promise.resolve(true)),
  getAccessToken: vi.fn(() => 'session-token'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn() } as unknown as RunRestSetContext['message'],
  notification: { error: vi.fn(), success: vi.fn() } as unknown as RunRestSetContext['notification'],
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  setLoading: vi.fn(),
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

/** The gated-list read, then what each write answers, in order. */
const serve = (answers: (() => Promise<Response>)[]) => {
  const queue = [...answers]
  const fetchMock = vi.fn((url: string) => (url.includes('gated')
    ? response(200, { data: { [GATED_ACTIONS_KEY]: JSON.stringify(gated) } })
    : (queue.shift() ?? (() => response(200, {})))()))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const writes = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.filter(([url]) => !(url).includes('gated')) as unknown as [string, RequestInit][]
const authOf = (call: [string, RequestInit]) => (call[1].headers as Record<string, string>).Authorization
const cred = (over = {}) => ({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com', ...over })
const reopen = { actionId: 'decide', widget: 'Button:krateo-system/decide' }
/** Stands in for the person: a dialog that asks to verify, verifies; every dialog is confirmed. */
const personWhoVerifies = () => vi.fn((...args: unknown[]) => {
  if (args[4]) { holdCredential(cred()) }
  return Promise.resolve(true)
}) as unknown as RunRestSetContext['confirm']
/** What the nth dialog was told about the verification it asks for. */
const verifyAskedBy = (ctx: RunRestSetContext, nth: number): unknown => ((ctx.confirm as Mock).mock.calls[nth] as unknown[])[4]

describe('a write set and the step-up gate', () => {
  beforeEach(() => {
    resetGatedActionsCache()
    clearStepUpCredentials()
    localStorage.clear()
    signIn('admin@example.com')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('ANY op gated and no credential: after the ONE confirm, NOTHING is sent (not even the ungated op before it), and the person is asked', async () => {
    const fetchMock = serve([])
    const stepUp = stepUpFor()
    const ctx = makeCtx({ stepUp })
    const results = await runRestSet(SET, ctx, undefined, { reopen })

    expect(results).toBeNull()
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    expect(writes(fetchMock)).toHaveLength(0)
    expect(stepUp.require).toHaveBeenCalledWith({ acr: 'gold', action: reopen, expiredAt: undefined, label: 'Approving an access request' })
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('a gated op with no credential: the set\'s ONE confirm carries the Verify request (and no Verified line)', async () => {
    serve([])
    const ctx = makeCtx({ stepUp: stepUpFor() })
    await runRestSet(SET, ctx, undefined, { reopen })
    const call = (ctx.confirm as Mock).mock.calls[0] as unknown[]
    expect(call[3]).toBeUndefined()
    expect(call[4]).toEqual({ acr: 'gold', expiredAt: undefined, label: 'Approving an access request', reopen })
  })

  it('with a credential: the matching op carries the step-up bearer, the other keeps the session token; the confirm shows the Verified line', async () => {
    holdCredential(cred())
    const fetchMock = serve([])
    const ctx = makeCtx({ stepUp: stepUpFor() })
    const results = await runRestSet(SET, ctx)

    expect(results?.every((result) => result.ok)).toBe(true)
    const sent = writes(fetchMock)
    expect(sent.map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token'])
    const verified = (ctx.confirm as Mock).mock.calls[0][3] as { username: string }
    expect(verified.username).toBe('admin@example.com')
  })

  it('a set with no gated op is what it always was: the session token, the confirm with its two arguments', async () => {
    holdCredential(cred())
    const fetchMock = serve([])
    const stepUp = stepUpFor()
    const ctx = makeCtx({ stepUp })
    await runRestSet(PLAIN_SET, ctx)

    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer session-token'])
    expect((ctx.confirm as Mock).mock.calls[0]).toHaveLength(2)
    expect(stepUp.require).not.toHaveBeenCalled()
  })

  it('a context with no gate sends as today', async () => {
    const fetchMock = serve([])
    const results = await runRestSet(SET, makeCtx())
    expect(results).toHaveLength(2)
    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer session-token'])
    expect(fetchMock.mock.calls.some(([url]) => (url).includes('gated'))).toBe(false)
  })

  it('a credential that ran out while the confirm was open counts as none: nothing is sent', async () => {
    holdCredential(cred({ expiresAt: Date.now() + 60_000 }))
    const fetchMock = serve([])
    vi.useFakeTimers({ toFake: ['Date'] })
    const ctx = makeCtx({
      confirm: vi.fn(() => { vi.setSystemTime(Date.now() + 120_000); return Promise.resolve(true) }),
      stepUp: stepUpFor(),
    })
    try {
      expect(await runRestSet(SET, ctx)).toBeNull()
    } finally { vi.useRealTimers() }
    expect(writes(fetchMock)).toHaveLength(0)
    expect((ctx.stepUp as unknown as { require: Mock }).require).toHaveBeenCalledWith(expect.objectContaining({ acr: 'gold', expiredAt: expect.any(Number) as number }))
  })

  describe('a refusal from the cluster (the list did not foresee the op)', () => {
    it('on the FIRST op: nothing was written, so the set is run once more and its own confirm asks for the verification, without leaving the page', async () => {
      const fetchMock = serve([() => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { reopen })

      expect(results?.map(({ ok }) => ok)).toEqual([true, true])
      expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token', 'Bearer session-token'])
      expect(verifyAskedBy(ctx, 1)).toMatchObject({ acr: 'gold', label: 'Approving an access request', reopen })
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).not.toHaveBeenCalled()
    })

    it('on a LATER op: the verification is asked in place, and the set goes on from that op: nothing is written twice', async () => {
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { fromForm: true, reopen: null })

      expect(writes(fetchMock).map(([url]) => url)).toEqual([`http://sp${PLAIN_SET[0].path}`, `http://sp${PLAIN_SET[1].path}`, `http://sp${PLAIN_SET[1].path}`])
      expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer session-token', 'Bearer step-up-token'])
      expect(results).toEqual([expect.objectContaining({ index: 0, ok: true }), expect.objectContaining({ index: 1, ok: true })])
      // The dialog lists only what is still to be sent, and knows that something was made already.
      expect((ctx.confirm as Mock).mock.calls[1][0]).toMatchObject({ count: 1 })
      expect(verifyAskedBy(ctx, 1)).toMatchObject({ acr: 'gold', applied: 1, label: 'Approving an access request', reopen: null })
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).not.toHaveBeenCalled()
      expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    })

    it('the FIRST and then the SECOND op are refused: one verification serves both, and all is written', async () => {
      const fetchMock = serve([() => response(403, demand), () => response(201, {}), () => response(403, demand)])
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { fromForm: true, reopen: null })

      expect(results?.map(({ ok }) => ok)).toEqual([true, true])
      expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token', 'Bearer session-token', 'Bearer step-up-token'])
      // The set's confirm, and the one that verified. The verification held covers the second op: no third dialog.
      expect(ctx.confirm).toHaveBeenCalledTimes(2)
    })

    it.each([403, 404, 500, 'offline'] as const)('the list cannot be read (%s), from a Form: every gated write is refused first, one verification serves them all, and nothing is written twice', async (status) => {
      const written: string[] = []
      const fetchMock = vi.fn((url: string, init?: RequestInit) => {
        if (url.includes('gated')) { return status === 'offline' ? Promise.reject(new TypeError('offline')) : response(status, { message: 'the list cannot be read', reason: status === 403 ? 'Forbidden' : 'NotFound' }) }
        if ((init?.headers as Record<string, string>).Authorization !== 'Bearer step-up-token') { return response(403, demand) }
        written.push(url)
        return response(201, {})
      })
      vi.stubGlobal('fetch', fetchMock)
      const stepUp = stepUpFor()
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { fromForm: true, reopen: null })

      expect(fetchMock.mock.calls.some(([url]) => url.includes('gated'))).toBe(true)
      expect(results?.map(({ ok }) => ok)).toEqual([true, true])
      expect(written).toEqual(PLAIN_SET.map(({ path }) => `http://sp${path}`))
      expect(ctx.confirm).toHaveBeenCalledTimes(2)
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).not.toHaveBeenCalled()
    })

    it('the list cannot be read and only the SECOND write is gated: asked in place, and cancelled it says what is missing', async () => {
      const fetchMock = vi.fn((url: string) => {
        if (url.includes('gated')) { return response(403, { message: 'the list cannot be read', reason: 'Forbidden' }) }
        return url.endsWith(PLAIN_SET[1].path) ? response(403, demand) : response(201, {})
      })
      vi.stubGlobal('fetch', fetchMock)
      const ctx = makeCtx({ confirm: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false), stepUp: stepUpFor() })
      await runRestSet(PLAIN_SET, ctx, undefined, { fromForm: true, reopen: null })

      expect(verifyAskedBy(ctx, 1)).toMatchObject({ acr: 'gold', applied: 1 })
      expect((ctx.notification.error as Mock).mock.calls[0][0]).toMatchObject({ description: 'You didn’t complete the verification. 1 of 2 steps is done and stays. Still to do: configmaps other.', duration: 0 })
    })

    it('the THIRD op is refused: the first two are not written again', async () => {
      const third: WriteOp = { path: '/call?resource=configmaps&apiVersion=v1&name=third&namespace=team-a', payload: {}, verb: 'PATCH' }
      const fetchMock = serve([() => response(200, {}), () => response(200, {}), () => response(403, demand)])
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() })
      const results = await runRestSet([...PLAIN_SET, third], ctx, undefined, { reopen })

      expect(results?.map(({ ok }) => ok)).toEqual([true, true, true])
      expect(writes(fetchMock)).toHaveLength(4)
      expect(verifyAskedBy(ctx, 1)).toMatchObject({ applied: 2 })
    })

    it('cancelled on a LATER op: nothing more is sent, and the person reads what is made and which steps are missing', async () => {
      const third: WriteOp = { path: '/call?resource=secrets&apiVersion=v1&name=third&namespace=team-a', payload: { kind: 'Secret', metadata: { name: 'third' } }, verb: 'POST' }
      const second: WriteOp = { path: PLAIN_SET[1].path, payload: { kind: 'ConfigMap', metadata: { name: 'other' } }, verb: 'PATCH' }
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ confirm: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false), stepUp })
      const results = await runRestSet([PLAIN_SET[0], second, third], ctx, undefined, { fromForm: true, reopen: null })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(results?.map(({ ok }) => ok)).toEqual([true, false])
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
      const shown = (ctx.notification.error as Mock).mock.calls[0][0] as { description: string; duration?: number; message: string }
      expect(shown.message).toBe('The change was only partly made')
      expect(shown.description).toBe('You didn’t complete the verification. 1 of 3 steps is done and stays. Still to do: ConfigMap other, Secret third.')
      // It stays until the person closes it: it is the only place that says what is missing.
      expect(shown.duration).toBe(0)
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.invalidateQueries).toHaveBeenCalled()
    })

    it.each([['verified', true], ['closed the dialog', false]])('someone else signed in while the verification was open, and %s: the set ends there, says so, and asks the new person nothing', async (_what, answer) => {
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const confirm = vi.fn((...args: unknown[]) => {
        if (!args[4]) { return Promise.resolve(true) }
        signIn('other@example.com')
        holdCredential(cred({ username: 'other@example.com' }))
        return Promise.resolve(answer)
      }) as unknown as RunRestSetContext['confirm']
      const stepUp = stepUpFor()
      const lookAgain = vi.fn(() => Promise.resolve(undefined))
      const ctx = makeCtx({ confirm, stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { lookAgain, reopen: null })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(results?.map(({ ok }) => ok)).toEqual([true, false])
      expect(stepUp.require).not.toHaveBeenCalled()
      // Nothing is read in the new person's name for the old person's set either.
      expect(lookAgain).not.toHaveBeenCalled()
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
      expect((ctx.notification.error as Mock).mock.calls[0][0]).toMatchObject({ description: 'Step 2 of 2 wasn’t sent: someone else signed in on this browser. 1 step was already done and stays.', message: 'The change was only partly made' })
    })

    describe('the look again, before the refused op is sent once more', () => {
      const answers = () => serve([() => response(200, {}), () => response(403, demand)])

      it('comes after the verification and before the op, from the op that is still missing; the set stays confirmed ONCE', async () => {
        const order: string[] = []
        const fetchMock = answers()
        const base = fetchMock.getMockImplementation()!
        fetchMock.mockImplementation((url: string) => {
          if (!url.includes('gated')) { order.push('write') }
          return base(url)
        })
        const verifies = personWhoVerifies() as (...all: unknown[]) => Promise<boolean>
        const confirm = vi.fn((...args: unknown[]) => {
          order.push(args[4] ? 'verify' : 'confirm')
          return verifies(...args)
        }) as unknown as RunRestSetContext['confirm']
        const ctx = makeCtx({ confirm, stepUp: stepUpFor() })
        const lookAgain = vi.fn((from: number) => {
          order.push(`look from ${from}`)
          return Promise.resolve(undefined)
        })
        const beforeSend = vi.fn(() => {
          order.push('before')
          return Promise.resolve(true)
        })
        const onConfirmed = vi.fn(() => { order.push('confirmed') })
        await runRestSet(PLAIN_SET, ctx, undefined, { beforeSend, lookAgain, onConfirmed, reopen: null })

        expect(order).toEqual(['confirm', 'before', 'confirmed', 'write', 'write', 'verify', 'look from 1', 'write'])
        expect(onConfirmed).toHaveBeenCalledTimes(1)
      })

      it.each([
        ['changed', 'Something this action depends on changed in the meantime, so the rest wasn’t sent. 1 of 2 steps is done and stays. Still to do: configmaps other. Reload the page and check before you try again.'],
        ['read-failed', 'Something this action needs couldn’t be read just now, so the rest wasn’t sent. 1 of 2 steps is done and stays. Still to do: configmaps other. Reload the page and look at what is there.'],
      ] as const)('stops the set (%s): nothing more is sent; what is done, what is missing and why are said once and stay', async (reason, sentence) => {
        const fetchMock = answers()
        const stepUp = stepUpFor()
        const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
        await runRestSet(PLAIN_SET, ctx, undefined, { lookAgain: () => Promise.resolve(reason), reopen: null })

        expect(writes(fetchMock)).toHaveLength(2)
        expect(ctx.notification.error).toHaveBeenCalledTimes(1)
        expect(ctx.notification.error).toHaveBeenCalledWith({ description: sentence, duration: 0, message: 'The change was only partly made' })
        expect(stepUp.require).not.toHaveBeenCalled()
        expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
      })

      it('the sign-in ended during the look: what is done and missing is said, and the sign-in opens', async () => {
        const fetchMock = answers()
        const onUnauthorized = vi.fn()
        const ctx = makeCtx({ confirm: personWhoVerifies(), onUnauthorized, stepUp: stepUpFor() })
        await runRestSet(PLAIN_SET, ctx, undefined, { lookAgain: () => Promise.reject(new SessionEndedError({ reason: 'Unauthorized' })), reopen: null })

        expect(writes(fetchMock)).toHaveLength(2)
        expect(onUnauthorized).toHaveBeenCalledTimes(1)
        expect(ctx.notification.error).toHaveBeenCalledTimes(1)
      })
    })

    it('the third op asks for a HIGHER level than the second: asked for each, goes on, and nothing is written twice', async () => {
      const higher = { ...demand, message: 'krateo:step-up-required acr=platinum capability=other.write; Changing something else' }
      const third: WriteOp = { path: '/call?resource=configmaps&apiVersion=v1&name=third&namespace=team-a', payload: {}, verb: 'PATCH' }
      const fetchMock = serve([() => response(200, {}), () => response(403, demand), () => response(200, {}), () => response(403, higher), () => response(200, {})])
      const confirm = vi.fn((...args: unknown[]) => {
        const verify = args[4] as { acr: string } | undefined
        if (verify) { holdCredential(cred({ acr: verify.acr, token: `${verify.acr}-token` })) }
        return Promise.resolve(true)
      }) as unknown as RunRestSetContext['confirm']
      const ctx = makeCtx({ confirm, stepUp: stepUpFor() })
      const results = await runRestSet([...PLAIN_SET, third], ctx, undefined, { reopen: null })

      expect(results?.map(({ ok }) => ok)).toEqual([true, true, true])
      expect(verifyAskedBy(ctx, 1)).toMatchObject({ acr: 'gold', applied: 1 })
      expect(verifyAskedBy(ctx, 2)).toMatchObject({ acr: 'platinum', applied: 2 })
      expect(writes(fetchMock).map((call) => [new URL(call[0]).searchParams.get('name'), authOf(call)])).toEqual([
        ['audit', 'Bearer session-token'],
        ['other', 'Bearer session-token'], ['other', 'Bearer gold-token'],
        ['third', 'Bearer session-token'], ['third', 'Bearer platinum-token'],
      ])
    })

    it.each([
      ['the same demand (403)', 403, demand],
      ['a level that is not enough (401)', 401, { details: { causes: [{ reason: 'InsufficientAssurance' }] }, message: 'not enough' }],
      ['still no step-up seen (401)', 401, { details: { causes: [{ reason: 'StepUpRequired' }] }, message: 'step-up' }],
    ])('a verification that was HELD already is refused again, %s: exactly one repeat, no further ask, a visible end', async (_what, status, body) => {
      holdCredential(cred())
      const fetchMock = serve([() => response(200, {}), () => response(403, demand), () => response(status, body)])
      const stepUp = stepUpFor()
      const onUnauthorized = vi.fn()
      const ctx = makeCtx({ confirm: personWhoVerifies(), onUnauthorized, stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { reopen: null })

      // The verification was refused, not the sign-in: the person is not asked to sign in again.
      expect(onUnauthorized).not.toHaveBeenCalled()
      expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer session-token', 'Bearer step-up-token'])
      expect(results?.map(({ ok }) => ok)).toEqual([true, false])
      expect(ctx.confirm).toHaveBeenCalledTimes(1)
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
      expect((ctx.notification.error as Mock).mock.calls[0][0]).toMatchObject({ message: 'The change was only partly made' })
    })

    it('refused again WITH the verification: the ordinary failure, no further ask', async () => {
      const fetchMock = serve([() => response(200, {}), () => response(403, demand), () => response(403, demand)])
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { reopen: null })

      expect(writes(fetchMock)).toHaveLength(3)
      expect(results?.map(({ ok }) => ok)).toEqual([true, false])
      expect(ctx.confirm).toHaveBeenCalledTimes(2)
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    })

    it('an ordinary 403 is today\'s failure toast, and no verification is asked', async () => {
      serve([() => response(403, { message: 'forbidden: nope' })])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ stepUp })
      await runRestSet(PLAIN_SET, ctx, undefined, { reopen })

      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    })

    it('a step-up credential was sent and the cluster still refuses: no second ask', async () => {
      holdCredential(cred())
      serve([() => response(200, {}), () => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ stepUp })
      await runRestSet(SET, ctx)

      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    })
  })

  it('a dead end on op 2 of 3 (step-up not set up): the set\'s own toast says 1 applied and the rest not run, AND the not-configured notice follows', async () => {
    dismissStepUpNotice()
    holdCredential(cred())
    const fetchMock = serve([() => response(200, {}), () => response(401, { details: { causes: [{ reason: 'StepUpRequired' }] } })])
    const stepUp = stepUpFor()
    const ctx = makeCtx({ stepUp })
    const third: WriteOp = { path: plainPath, payload: {}, verb: 'PATCH' }
    await runRestSet([PLAIN_SET[0], SET[1], third], ctx)

    expect(writes(fetchMock)).toHaveLength(2)
    expect(stepUp.require).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    const shown = (ctx.notification.error as Mock).mock.calls[0][0] as { description: string; message: string }
    expect(shown.message).toBe('The change was only partly made')
    expect(shown.description).toContain('The step before it was already done and stays')
    expect(shown.description).toContain('The step after it was not run')
    expect(getStepUpNotice()?.kind).toBe('not-configured')
  })

  it('an `ops` action rides it: the gated op is asked for BEFORE any is sent, and the set is reopenable from a button', async () => {
    const fetchMock = serve([])
    const stepUp = stepUpFor()
    const refs: ResourcesRefs = { items: [
      { allowed: true, id: 'plain', path: plainPath, payload: {}, verb: 'PATCH' },
      { allowed: true, id: 'gated', path: gatedPath, payload: {}, verb: 'PATCH' },
    ] }
    const action = restAction({ id: 'decide', ops: [{ payload: { data: { a: 'b' } }, resourceRefId: 'plain' }, { payload: { spec: { decision: 'approved' } }, resourceRefId: 'gated' }], resourceRefId: 'plain' })
    const ctx = {
      apiBaseUrl: 'http://sp',
      closeDrawer: vi.fn(),
      confirm: vi.fn(() => Promise.resolve(true)),
      eventsBaseUrl: 'http://ev',
      getAccessToken: () => 'session-token',
      invalidateQueries: vi.fn(() => Promise.resolve()),
      message: { destroy: vi.fn(), loading: vi.fn() },
      navigate: vi.fn(),
      notification: { destroy: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() },
      openDrawer: vi.fn(),
      openModal: vi.fn(),
      provenanceEnabled: false,
      registerCleanup: vi.fn(),
      reloadRoutes: vi.fn(),
      resolveJq: vi.fn((expr: string) => Promise.resolve(expr)),
      setLoading: vi.fn(),
      stepUp,
      subscribeSse: () => () => undefined,
      supportsCallProvenance: () => Promise.resolve(false),
    } as unknown as ActionContext
    await dispatchAction(action, { resourcesRefs: refs, widget: { kind: 'Button', metadata: { name: 'decide', namespace: 'krateo-system' } } as never }, ctx)

    expect(writes(fetchMock)).toHaveLength(0)
    expect(stepUp.require).toHaveBeenCalledWith(expect.objectContaining({ acr: 'gold', action: { actionId: 'decide', widget: 'Button:krateo-system/decide' } }))
  })
})
