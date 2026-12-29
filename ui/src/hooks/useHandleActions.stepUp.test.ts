// @vitest-environment jsdom
/**
 * The step-up gate in the action dispatcher: after the person confirms and BEFORE anything is sent, a write on
 * the platform's gated list needs a step-up credential; every other write is exactly what it was.
 */
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { GATED_ACTIONS_KEY, resetGatedActionsCache } from '../stepup/gatedActionsRead'
import { clearStepUpCredentials, holdCredential } from '../stepup/stepUpCredential'
import { decideGate, recheckGate } from '../stepup/stepUpGate'
import { rowDigestOf } from '../stepup/stepUpPending'
import { signIn } from '../stepup/testSupport'
import type { StepUpGate } from '../stepup/useStepUpGate'
import type { ResourcesRefs, Widget } from '../types/Widget'

import { restAction } from './__fixtures__/restAction'
import { dispatchAction, type ActionContext } from './useHandleActions'

const gated = [{
  acr: 'gold',
  capability: 'access-request.decide',
  label: 'Approving an access request',
  match: { group: 'identity.example.com', resource: 'accessrequests', verbs: ['patch'] },
}]
const approvePath = '/call?resource=accessrequests&apiVersion=identity.example.com%2Fv1alpha1&name=req-1&namespace=team-a'
const refs = (path: string, verb: 'PATCH' | 'POST' = 'PATCH'): ResourcesRefs => ({ items: [{ allowed: true, id: 'ref', path, payload: {}, verb }] })
const widget = { kind: 'Table', metadata: { name: 'requests', namespace: 'krateo-system' } } as unknown as Widget
const decision = { spec: { decision: 'approved' } }

const stepUpFor = (require = vi.fn(() => Promise.resolve())): StepUpGate & { require: Mock } => ({
  decide: (method, url, resumedAcr) => decideGate({ apiBaseUrl: 'http://sp', gatedPath: '/call?gated', getAccessToken: () => 'session-token' }, method, url, resumedAcr),
  recheck: recheckGate,
  require,
})

const makeCtx = (over: Partial<ActionContext> = {}): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'session-token'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { destroy: vi.fn(), error: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn((expr: string) => Promise.resolve(`jq:${expr}`)),
  setLoading: vi.fn(),
  subscribeSse: () => () => undefined,
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

const response = (status: number, body: unknown) => Promise.resolve({ json: () => Promise.resolve(body), ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)

/** The gated-list read, then whatever the write answers. */
const serve = (write: () => Promise<Response>) => {
  const fetchMock = vi.fn((url: string) => (url.includes('gated') ? response(200, { data: { [GATED_ACTIONS_KEY]: JSON.stringify(gated) } }) : write()))
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock
}
const writes = (fetchMock: ReturnType<typeof serve>) => fetchMock.mock.calls.filter(([url]) => !(url).includes('gated')) as unknown as [string, RequestInit][]
const authOf = (call: [string, RequestInit]) => (call[1].headers as Record<string, string>).Authorization

const approve = (over = {}) => restAction({ id: 'approve', payload: decision, ...over })
const cred = (over = {}) => ({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com', ...over })

describe('the step-up gate in the dispatcher', () => {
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

  it('a gated write with no credential is NOT SENT: the person confirms, then is asked to verify, and the action is remembered to reopen', async () => {
    const fetchMock = serve(() => response(200, {}))
    const stepUp = stepUpFor()
    const ctx = makeCtx({ stepUp })
    await dispatchAction(approve(), { customPayload: { name: 'req-1', skip: { nested: true } }, resourcesRefs: refs(approvePath), triggerDanger: true, widget }, ctx)

    // Confirmed first, as today.
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    // Nothing sent.
    expect(writes(fetchMock)).toHaveLength(0)
    expect(stepUp.require).toHaveBeenCalledWith({
      acr: 'gold',
      action: { actionId: 'approve', danger: true, rowDigest: await rowDigestOf({ name: 'req-1' }), widget: 'Table:krateo-system/requests' },
      expiredAt: undefined,
      label: 'Approving an access request',
    })
    // The check value crosses the trip; no cell of the row (the name, the nested object) does.
    expect(JSON.stringify((stepUp.require as Mock).mock.calls)).not.toContain('req-1')
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('a gated write with no credential: the ONE confirm is where the person verifies (Verify request, with what to reopen); after it, one write with the step-up bearer and no second prompt', async () => {
    const fetchMock = serve(() => response(200, { metadata: { name: 'req-1', namespace: 'team-a' } }))
    const stepUp = stepUpFor()
    // The dialog verifies (stepup/verifyConfirm.ts) and resolves true: stand in for it by holding what it would hold.
    const ctx = makeCtx({
      confirm: vi.fn(() => {
        holdCredential(cred())
        return Promise.resolve(true)
      }),
      stepUp,
    })
    await dispatchAction(approve(), { customPayload: { name: 'req-1' }, resourcesRefs: refs(approvePath), widget }, ctx)

    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    const call = (ctx.confirm as Mock).mock.calls[0] as unknown[]
    expect(call[3]).toBeUndefined()
    expect(call[4]).toEqual({
      acr: 'gold',
      expiredAt: undefined,
      label: 'Approving an access request',
      reopen: { actionId: 'approve', rowDigest: await rowDigestOf({ name: 'req-1' }), widget: 'Table:krateo-system/requests' },
    })
    expect(stepUp.require).not.toHaveBeenCalled()
    const sent = writes(fetchMock)
    expect(sent).toHaveLength(1)
    expect(authOf(sent[0])).toBe('Bearer step-up-token')
  })

  it('the dialog is the same one, with a Verified line, when a credential is held; ONE click sends with the step-up bearer', async () => {
    holdCredential(cred())
    const fetchMock = serve(() => response(200, { metadata: { name: 'req-1', namespace: 'team-a' } }))
    const ctx = makeCtx({ stepUp: stepUpFor() })
    await dispatchAction(approve(), { resourcesRefs: refs(approvePath), widget }, ctx)

    const verified = (ctx.confirm as Mock).mock.calls[0][3] as { username: string; until: string }
    expect(verified).toEqual({ until: expect.stringMatching(/^\d{2}[:.]\d{2}$/) as string, username: 'admin@example.com' })
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    const [call] = writes(fetchMock)
    expect(authOf(call)).toBe('Bearer step-up-token')
    expect(call[1].method).toBe('PATCH')
  })

  it('a credential that runs out while the dialog is open sends nothing and asks again, saying when it ran out', async () => {
    const endsSoon = Date.now() + 15 * 60_000
    holdCredential(cred({ expiresAt: endsSoon }))
    const fetchMock = serve(() => response(200, {}))
    const stepUp = stepUpFor()
    const ctx = makeCtx({
      confirm: vi.fn(() => { vi.setSystemTime(endsSoon + 1000); return Promise.resolve(true) }),
      stepUp,
    })
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      await dispatchAction(approve(), { resourcesRefs: refs(approvePath), widget }, ctx)
    } finally { vi.useRealTimers() }
    expect(writes(fetchMock)).toHaveLength(0)
    expect(stepUp.require).toHaveBeenCalledWith(expect.objectContaining({ acr: 'gold', expiredAt: endsSoon }))
  })

  it('a declined confirmation asks nothing and sends nothing', async () => {
    const fetchMock = serve(() => response(200, {}))
    const stepUp = stepUpFor()
    await dispatchAction(approve(), { resourcesRefs: refs(approvePath), widget }, makeCtx({ confirm: vi.fn(() => Promise.resolve(false)), stepUp }))
    expect(writes(fetchMock)).toHaveLength(0)
    expect(stepUp.require).not.toHaveBeenCalled()
  })

  it('NON-GATED writes are exactly what they were: the session bearer, the same confirm arguments, the same headers', async () => {
    holdCredential(cred())
    const path = '/call?resource=configmaps&apiVersion=v1&name=layout&namespace=ns'
    const run = async (ctx: ActionContext) => {
      const fetchMock = serve(() => response(200, { metadata: { name: 'layout', namespace: 'ns' } }))
      await dispatchAction(restAction({ payload: { data: { a: 'b' } } }), { resourcesRefs: refs(path) }, ctx)
      const [[url, init]] = writes(fetchMock)
      // The abort signal is per call; everything else must match byte for byte.
      return { confirm: (ctx.confirm as Mock).mock.calls, write: [url, { ...init, signal: undefined }] as [string, RequestInit] }
    }
    const without = await run(makeCtx())
    const withGate = await run(makeCtx({ stepUp: stepUpFor() }))

    expect(authOf(withGate.write)).toBe('Bearer session-token')
    expect(withGate.write).toEqual(without.write)
    expect(withGate.confirm).toEqual(without.confirm)
    expect(withGate.confirm[0]).toHaveLength(3)
  })

  it('a gated write on a context with no gate (a public page, a test) goes out as before', async () => {
    const fetchMock = serve(() => response(200, {}))
    await dispatchAction(approve(), { resourcesRefs: refs(approvePath), widget }, makeCtx())
    expect(authOf(writes(fetchMock)[0])).toBe('Bearer session-token')
  })

  it('a gated list that cannot be read gates nothing', async () => {
    const fetchMock = vi.fn((url: string) => (url.includes('gated') ? response(503, {}) : response(200, {})))
    vi.stubGlobal('fetch', fetchMock)
    const stepUp = stepUpFor()
    await dispatchAction(approve(), { resourcesRefs: refs(approvePath), widget }, makeCtx({ stepUp }))
    expect(stepUp.require).not.toHaveBeenCalled()
    expect(fetchMock.mock.calls.filter(([url]) => !(url).includes('gated'))).toHaveLength(1)
  })

  describe('the platform refuses first', () => {
    const demand = { message: 'krateo:step-up-required acr=gold capability=access-request.decide; Approving an access request', reason: 'Forbidden' }

    it('a 403 naming the requirement: the action asks again in its own dialog, on this page, and the confirmed write carries the verification', async () => {
      const unlisted = '/call?resource=other&apiVersion=example.com%2Fv1&name=x&namespace=ns'
      const fetchMock = serve(() => response(403, demand))
      const stepUp = stepUpFor()
      const confirm = vi.fn((...args: unknown[]) => {
        if (args[4]) { holdCredential(cred()) }
        return Promise.resolve(true)
      })
      const ctx = makeCtx({ confirm: confirm as unknown as ActionContext['confirm'], stepUp })
      await dispatchAction(approve(), { resourcesRefs: refs(unlisted), widget }, ctx)

      expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token'])
      // What to reopen goes along for the one case that still leaves the page: the browser refused the window.
      expect(confirm.mock.calls[1][4]).toMatchObject({ acr: 'gold', label: 'Approving an access request', reopen: { actionId: 'approve', widget: 'Table:krateo-system/requests' } })
      expect(stepUp.require).not.toHaveBeenCalled()
    })

    it('any OTHER 403 is the ordinary error, untouched', async () => {
      serve(() => response(403, { message: 'only a member of the decider groups changes spec.decision', reason: 'Forbidden' }))
      const stepUp = stepUpFor()
      const ctx = makeCtx({ stepUp })
      await dispatchAction(approve(), { resourcesRefs: refs('/call?resource=other&apiVersion=example.com%2Fv1&name=x&namespace=ns'), widget }, ctx)
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    })

    it('REOPENED after that step-up: the credential just obtained rides on the one request, though the list never named it', async () => {
      holdCredential(cred())
      const fetchMock = serve(() => response(200, { metadata: { name: 'x', namespace: 'ns' } }))
      const ctx = makeCtx({ stepUp: stepUpFor() })
      await dispatchAction(approve(), { resourcesRefs: refs('/call?resource=other&apiVersion=example.com%2Fv1&name=x&namespace=ns'), stepUpAcr: 'gold', widget }, ctx)
      expect(authOf(writes(fetchMock)[0])).toBe('Bearer step-up-token')
      expect((ctx.confirm as Mock).mock.calls[0][3]).toBeDefined()
    })

    it('a 403 naming the requirement AFTER the step-up credential was sent is an ordinary error: no loop', async () => {
      holdCredential(cred())
      serve(() => response(403, demand))
      const stepUp = stepUpFor()
      const ctx = makeCtx({ stepUp })
      await dispatchAction(approve(), { resourcesRefs: refs(approvePath), widget }, ctx)
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    })
  })

  it('a 401 StepUpRequired on a write enters the same flow', async () => {
    serve(() => response(401, { details: { causes: [{ reason: 'StepUpRequired' }] } }))
    const stepUp = stepUpFor()
    const ctx = makeCtx({ stepUp })
    await dispatchAction(restAction({ payload: {} }), { resourcesRefs: refs('/call?resource=configmaps&apiVersion=v1&name=x&namespace=ns'), widget }, ctx)
    expect(stepUp.require).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('a session 401 on a write is today\'s error', async () => {
    serve(() => response(401, { details: { causes: [{ reason: 'SessionCredentialMissing' }] }, message: 'expired' }))
    const stepUp = stepUpFor()
    const ctx = makeCtx({ stepUp })
    await dispatchAction(restAction({ payload: {} }), { resourcesRefs: refs('/call?resource=configmaps&apiVersion=v1&name=x&namespace=ns'), widget }, ctx)
    expect(stepUp.require).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('an action that cannot be reopened (a Form submit, an agent) is not remembered, but still asks', async () => {
    serve(() => response(200, {}))
    const stepUp = stepUpFor()
    await dispatchAction(approve(), { onFailed: () => true, resourcesRefs: refs(approvePath), widget }, makeCtx({ stepUp }))
    expect(stepUp.require).toHaveBeenCalledWith(expect.objectContaining({ action: null }))
    stepUp.require.mockClear()
    await dispatchAction(approve(), { origin: { actor: 'agent' }, resourcesRefs: refs(approvePath), widget }, makeCtx({ stepUp }))
    expect(stepUp.require).toHaveBeenCalledWith(expect.objectContaining({ action: null }))
  })
})
