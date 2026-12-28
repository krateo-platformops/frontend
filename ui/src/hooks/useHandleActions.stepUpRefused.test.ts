// @vitest-environment jsdom
/**
 * A write the platform refused for lack of a step-up, which the gated list does not name, from a Form (nothing can reopen it). The next try
 * of the SAME write carries the verification; nothing else does.
 */
import { SpanStatusCode, trace } from '@opentelemetry/api'
import { WebTracerProvider, type ReadableSpan } from '@opentelemetry/sdk-trace-web'
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { ContractSpanProcessor, SPAN_NAMES } from '../otel/spanContract'
import { GATED_ACTIONS_KEY, resetGatedActionsCache } from '../stepup/gatedActionsRead'
import { clearStepUpCredentials, holdCredential } from '../stepup/stepUpCredential'
import { decideGate, recheckGate } from '../stepup/stepUpGate'
import { signIn } from '../stepup/testSupport'
import type { StepUpGate } from '../stepup/useStepUpGate'
import type { ResourcesRefs, Widget } from '../types/Widget'

import { restAction } from './__fixtures__/restAction'
import { runRestSet } from './runRestSet'
import { dispatchAction, type ActionContext } from './useHandleActions'

const gated = [{
  acr: 'gold',
  capability: 'access-request.decide',
  label: 'Approving an access request',
  match: { group: 'identity.example.com', resource: 'accessrequests', verbs: ['patch'] },
}]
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

const cred = (over = {}) => ({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com', ...over })

const freeGated = '/call?resource=things&apiVersion=example.com%2Fv1&name=orders&namespace=team-a'
const refusal = { message: 'admission webhook denied the request: krateo:step-up-required acr=gold capability=things.create; Creating a thing', reason: 'Forbidden' }

/** A platform that refuses every write that does not carry the step-up bearer. */
const platform = () => {
  const fetchMock = vi.fn((url: string, init?: RequestInit) => {
    if (url.includes('gated')) { return response(200, { data: { [GATED_ACTIONS_KEY]: JSON.stringify(gated) } }) }
    const bearer = (init?.headers as Record<string, string>).Authorization
    return bearer === 'Bearer step-up-token' ? response(201, { metadata: { name: 'orders', namespace: 'team-a' } }) : response(403, refusal)
  })
  vi.stubGlobal('fetch', fetchMock)
  return fetchMock as unknown as ReturnType<typeof serve>
}

/** What a Form passes beside the values: a failure handler of its own, so nothing can reopen the action. */
const fromForm = (name = 'orders') => ({ customPayload: { metadata: { name, namespace: 'team-a' } }, onFailed: () => false, resourcesRefs: refs(freeGated.replace('name=orders', `name=${name}`), 'POST'), widget })
const create = (name = 'orders') => restAction({ id: 'create', payload: { ...decision, metadata: { name, namespace: 'team-a' } } })

/** Stands in for the person: the confirm that asks to verify, verifies (stepup/verifyConfirm.ts holds what it got) and confirms. */
const personWhoVerifies = () => vi.fn((...args: unknown[]) => {
  if (args[4]) { holdCredential(cred()) }
  return Promise.resolve(true)
}) as unknown as ActionContext['confirm']

let recorded: ReadableSpan[] = []
const formSubmits = (): ReadableSpan[] => recorded.filter(({ name }) => name === SPAN_NAMES.formSubmit)
const recordSpans = () => {
  recorded = []
  trace.disable()
  const recorder = { forceFlush: () => Promise.resolve(), onEnd: (span: ReadableSpan) => { recorded.push(span) }, onStart: () => undefined, shutdown: () => Promise.resolve() }
  trace.setGlobalTracerProvider(new WebTracerProvider({ spanProcessors: [new ContractSpanProcessor(recorder, 'https://portal.krateo.dev/content')] }))
}

describe('a Form write the platform refused for a step-up', () => {
  beforeEach(() => {
    recordSpans()
    resetGatedActionsCache()
    clearStepUpCredentials()
    localStorage.clear()
    signIn('admin@example.com')
    vi.spyOn(console, 'warn').mockImplementation(() => undefined)
  })
  afterEach(() => {
    trace.disable()
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('asks in its own confirm, without leaving the page, and the confirmed write carries the step-up bearer', async () => {
    const fetchMock = platform()
    const stepUp = stepUpFor()
    const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
    await dispatchAction(create(), fromForm(), ctx)

    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token'])
    expect((ctx.confirm as unknown as Mock).mock.calls[1][4]).toMatchObject({ acr: 'gold', fromForm: true, reopen: null })
    // No trip to the sign-in provider by redirect, which would lose what was typed.
    expect(stepUp.require).not.toHaveBeenCalled()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it.each([403, 404])('asks in its own confirm when the list read answers %i, and writes exactly twice', async (status) => {
    const fetchMock = vi.fn((url: string, init?: RequestInit) => {
      if (url.includes('gated')) { return response(status, { message: 'the list cannot be read', reason: status === 403 ? 'Forbidden' : 'NotFound' }) }
      const bearer = (init?.headers as Record<string, string>).Authorization
      return bearer === 'Bearer step-up-token' ? response(201, { metadata: { name: 'orders', namespace: 'team-a' } }) : response(403, refusal)
    })
    vi.stubGlobal('fetch', fetchMock)
    const stepUp = stepUpFor()
    const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
    await dispatchAction(create(), { ...fromForm(), interaction: { kind: 'form.submit', route: '/things' } }, ctx)

    expect(fetchMock.mock.calls.some(([url]) => url.includes('gated'))).toBe(true)
    expect(writes(fetchMock as unknown as ReturnType<typeof serve>).map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token'])
    expect((ctx.confirm as unknown as Mock).mock.calls[1][4]).toMatchObject({ acr: 'gold', fromForm: true, reopen: null })
    expect(stepUp.require).not.toHaveBeenCalled()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('declined the second time: nothing more is sent, and the next press asks again and then sends once', async () => {
    const fetchMock = platform()
    const ctx = makeCtx({ confirm: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false), stepUp: stepUpFor() })
    await dispatchAction(create(), fromForm(), ctx)
    expect(writes(fetchMock)).toHaveLength(1)

    const again = makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() })
    await dispatchAction(create(), fromForm(), again)
    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token'])
  })

  it('another target does not carry it', async () => {
    const fetchMock = platform()
    await dispatchAction(create(), fromForm(), makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() }))
    fetchMock.mockClear()
    await dispatchAction(create('billing'), fromForm('billing'), makeCtx({ confirm: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false), stepUp: stepUpFor() }))

    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token'])
  })

  it('a create that names no object is remembered by its collection', async () => {
    const fetchMock = platform()
    const nameless = () => restAction({ id: 'create', payload: decision })
    await dispatchAction(nameless(), fromForm(), makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() }))
    fetchMock.mockClear()
    await dispatchAction(nameless(), fromForm(), makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() }))

    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer step-up-token'])
  })

  it('another person does not carry it', async () => {
    const fetchMock = platform()
    await dispatchAction(create(), fromForm(), makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() }))
    fetchMock.mockClear()
    signIn('other@example.com')
    holdCredential(cred({ username: 'other@example.com' }))
    await dispatchAction(create(), fromForm(), makeCtx({ confirm: vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false), stepUp: stepUpFor() }))

    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token'])
  })

  it('a 403 although the step-up bearer was sent is an ordinary refusal: no further try', async () => {
    const fetchMock = serve(() => response(403, refusal))
    const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() })
    const onFailed = vi.fn(() => true)
    await dispatchAction(create(), { ...fromForm(), onFailed }, ctx)

    expect(writes(fetchMock)).toHaveLength(2)
    expect(onFailed).toHaveBeenCalledTimes(1)
  })

  it('an action with no confirm is never run again by itself, although a verification is held', async () => {
    const fetchMock = serve(() => response(403, refusal))
    holdCredential(cred())
    const stepUp = stepUpFor()
    const ctx = makeCtx({ stepUp })
    await dispatchAction(restAction({ confirmAgentOnly: true, id: 'create', payload: decision }), fromForm(), ctx)

    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token'])
    expect(ctx.confirm).not.toHaveBeenCalled()
    // The person is asked instead (the verification dialog).
    expect(stepUp.require).toHaveBeenCalledTimes(1)
  })

  it('a form submit refused and then confirmed is one failed interaction and one successful one', async () => {
    platform()
    await dispatchAction(create(), { ...fromForm(), interaction: { kind: 'form.submit', route: '/things' } }, makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() }))

    expect(formSubmits().map(({ status }) => status.code)).toEqual([SpanStatusCode.ERROR, SpanStatusCode.UNSET])
  })

  it('declined at the second confirm, the interaction is the one failed try', async () => {
    platform()
    await dispatchAction(create(), { ...fromForm(), interaction: { kind: 'form.submit', route: '/things' } }, makeCtx({ confirm: vi.fn().mockResolvedValueOnce(true).mockResolvedValueOnce(false), stepUp: stepUpFor() }))

    expect(formSubmits().map(({ status }) => status.code)).toEqual([SpanStatusCode.ERROR])
  })

  it('a write set refused at its first write is run once more, with the verification in its confirm', async () => {
    const fetchMock = platform()
    const stepUp = stepUpFor()
    const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
    await runRestSet([{ path: freeGated, payload: {}, verb: 'POST' }], ctx, undefined, { fromForm: true, reopen: null })

    expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer step-up-token'])
    expect(stepUp.require).not.toHaveBeenCalled()
  })
})
