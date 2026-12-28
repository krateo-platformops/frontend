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
    it('on the FIRST op: nothing was written, so the prompt says nothing of it, the action is reopened, and no error is shown', async () => {
      serve([() => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ stepUp })
      await runRestSet(PLAIN_SET, ctx, undefined, { reopen })

      expect(stepUp.require).toHaveBeenCalledTimes(1)
      expect(stepUp.require).toHaveBeenCalledWith({ acr: 'gold', action: reopen, capability: 'access-request.decide', kind: 'require', label: 'Approving an access request' })
      expect(ctx.notification.error).not.toHaveBeenCalled()
    })

    it('on a LATER op: the earlier op WAS written, so the prompt says how many, the set is NOT reopened (it would write it twice), and what was applied is revalidated', async () => {
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ stepUp })
      await runRestSet(PLAIN_SET, ctx, undefined, { reopen })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(stepUp.require).toHaveBeenCalledWith({ acr: 'gold', action: null, applied: 1, capability: 'access-request.decide', kind: 'require', label: 'Approving an access request' })
      expect(ctx.notification.error).not.toHaveBeenCalled()
      expect(ctx.invalidateQueries).toHaveBeenCalled()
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
