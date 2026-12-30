// @vitest-environment jsdom
/**
 * The PAUSE of a write set (runRestSet): a later op is refused until the person verifies. What the person sees and reads meanwhile, what the
 * browser asks, which verification each op carries, and every way in which the set ends there. The gate itself: runRestSet.stepUp.test.ts.
 */
import { afterEach, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { setLocale } from '../i18n'
import { GATED_ACTIONS_KEY, resetGatedActionsCache } from '../stepup/gatedActionsRead'
import { clearStepUpCredentials, holdCredential } from '../stepup/stepUpCredential'
import { decideGate, recheckGate } from '../stepup/stepUpGate'
import { signIn } from '../stepup/testSupport'
import type { StepUpGate } from '../stepup/useStepUpGate'
import { SessionEndedError } from '../utils/sessionEndedError'
import { hasUnsavedWork } from '../utils/unsavedWork'

import { runRestSet, type RunRestSetContext, type WriteOp } from './runRestSet'
import { haltedSentence } from './setStepUp'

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

describe('a write set and the pause of a verification', () => {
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

  describe('a set that pauses part-way', () => {
    const SECOND_GATED: WriteOp = { path: gatedPath.replace('req-1', 'req-2'), payload: {}, verb: 'PATCH' }
    const errorOf = (ctx: RunRestSetContext) => (ctx.notification.error as Mock).mock.calls.map(([shown]) => shown as { description: string; duration?: number; message: string })
    const confirmThen = (verify: (request: { onNotPossible?: () => void }) => boolean) => vi.fn((...args: unknown[]) =>
      Promise.resolve(args[4] ? verify(args[4] as { onNotPossible?: () => void }) : true)) as unknown as RunRestSetContext['confirm']
    const leaveAsks = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }

    it('the verification sent was refused with a 401 and the person cancels: the set says so, and the sign-in does not open', async () => {
      holdCredential(cred())
      serve([() => response(200, {}), () => response(401, {})])
      const onUnauthorized = vi.fn()
      const ctx = makeCtx({ confirm: confirmThen(() => false), onUnauthorized, stepUp: stepUpFor() })
      await runRestSet(SET, ctx, undefined, { reopen: null })

      expect(onUnauthorized).not.toHaveBeenCalled()
      expect(errorOf(ctx)).toHaveLength(1)
      expect(errorOf(ctx)[0].description).toContain('You didn’t complete the verification.')
    })

    it('the verification sent was refused with a 401 and the sign-in ends during the look: the sign-in opens once', async () => {
      holdCredential(cred())
      serve([() => response(200, {}), () => response(401, {})])
      const onUnauthorized = vi.fn()
      const ctx = makeCtx({ confirm: personWhoVerifies(), onUnauthorized, stepUp: stepUpFor() })
      await runRestSet(SET, ctx, undefined, { lookAgain: () => Promise.reject(new SessionEndedError({ reason: 'Unauthorized' })), reopen: null })

      expect(onUnauthorized).toHaveBeenCalledTimes(1)
    })

    it('verified once more part-way: every later op carries the new verification, and nobody is asked again', async () => {
      holdCredential(cred({ token: 'old-token' }))
      const fetchMock = serve([() => response(200, {}), () => response(401, {})])
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() })
      const results = await runRestSet([...SET, SECOND_GATED], ctx, undefined, { reopen: null })

      expect(results?.map(({ ok }) => ok)).toEqual([true, true, true])
      expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer old-token', 'Bearer step-up-token', 'Bearer step-up-token'])
      expect(ctx.confirm).toHaveBeenCalledTimes(2)
    })

    it('a verification that ran out while the set was running is sent as it was, never the session token', async () => {
      holdCredential(cred({ token: 'old-token' }))
      const fetchMock = serve([
        () => {
          clearStepUpCredentials()
          return response(200, {})
        },
      ])
      await runRestSet(SET, makeCtx({ stepUp: stepUpFor() }))

      expect(writes(fetchMock).map(authOf)).toEqual(['Bearer session-token', 'Bearer old-token'])
    })

    it('the control is shown as working in every part of the pause but the dialog', async () => {
      serve([() => response(200, {}), () => response(403, demand)])
      const seen: [string, boolean][] = []
      let loading = false
      const gate = stepUpFor()
      const verifies = personWhoVerifies() as (...all: unknown[]) => Promise<boolean>
      const ctx = makeCtx({
        confirm: ((...args: unknown[]) => {
          if (args[4]) { seen.push(['dialog', loading]) }
          return verifies(...args)
        }) as unknown as RunRestSetContext['confirm'],
        setLoading: (value: boolean) => { loading = value },
        stepUp: {
          ...gate,
          decide: (method, url, acr) => {
            if (acr) { seen.push(['decide', loading]) }
            return gate.decide(method, url, acr)
          },
        },
      })
      await runRestSet(PLAIN_SET, ctx, undefined, {
        lookAgain: () => {
          seen.push(['look', loading])
          return Promise.resolve(undefined)
        },
        reopen: null,
      })

      expect(seen).toEqual([['decide', true], ['dialog', false], ['look', true]])
      expect(loading).toBe(false)
    })

    it('a later op refused with no level named: a message says what is done and what is to do, and the page is not left', async () => {
      const fetchMock = serve([() => response(200, {}), () => response(401, { details: { causes: [{ reason: 'StepUpRequired' }] } })])
      const stepUp = stepUpFor()
      const onUnauthorized = vi.fn()
      const ctx = makeCtx({ onUnauthorized, stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { reopen })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(results?.map(({ ok }) => ok)).toEqual([true, false])
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(onUnauthorized).not.toHaveBeenCalled()
      expect(errorOf(ctx)).toEqual([{ description: 'The verification wasn’t possible, so the rest wasn’t sent. 1 of 2 steps is done and stays. Still to do: configmaps other.', duration: 0, message: 'The change was only partly made' }])
    })

    it('a later op refused with a level the portal cannot ask for: the set ends there in the same way', async () => {
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const stepUp = { ...stepUpFor(), decide: () => Promise.resolve({ kind: 'open' as const }) }
      const ctx = makeCtx({ stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, { reopen })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(results?.map(({ ok }) => ok)).toEqual([true, false])
      expect(ctx.confirm).toHaveBeenCalledTimes(1)
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(errorOf(ctx)).toEqual([{ description: 'The verification wasn’t possible, so the rest wasn’t sent. 1 of 2 steps is done and stays. Still to do: configmaps other.', duration: 0, message: 'The change was only partly made' }])
    })

    it('the browser asks before the page is closed or reloaded, from the first pause to the end of the set', async () => {
      const asked: [string, boolean][] = []
      const note = (when: string) => { asked.push([when, leaveAsks()]) }
      const answer = (when: string, status: number, body: unknown) => () => {
        note(when)
        return response(status, body)
      }
      serve([answer('first write', 200, {}), answer('refused write', 403, demand), answer('sent again', 200, {})])
      const ctx = makeCtx({
        confirm: confirmThen(() => {
          note('dialog')
          holdCredential(cred())
          return true
        }),
        stepUp: stepUpFor(),
      })
      await runRestSet(PLAIN_SET, ctx, undefined, { reopen: null })
      note('after')

      expect(asked).toEqual([['first write', false], ['refused write', false], ['dialog', true], ['sent again', true], ['after', false]])
      expect(hasUnsavedWork()).toBe(false)
    })

    it('a set that stops holds the page no longer either', async () => {
      serve([() => response(200, {}), () => response(403, demand)])
      await runRestSet(PLAIN_SET, makeCtx({ confirm: confirmThen(() => false), stepUp: stepUpFor() }), undefined, { reopen: null })

      expect(leaveAsks()).toBe(false)
    })

    it('a removal still to do is said as one, in English and in Italian', async () => {
      const ops: WriteOp[] = [SET[0], { path: '/call?resource=roles&apiVersion=rbac.authorization.k8s.io%2Fv1&name=share&namespace=team-a', payload: { kind: 'Role', metadata: { name: 'share' } }, verb: 'DELETE' }, SECOND_GATED]
      expect(haltedSentence('unverified', ops, 1)).toBe('You didn’t complete the verification. 1 of 3 steps is done and stays. Still to do: remove Role share, accessrequests req-2.')
      await setLocale('it')
      try {
        expect(haltedSentence('unverified', ops, 1)).toContain('Ancora da fare: rimuovere Role share, accessrequests req-2.')
      } finally {
        await setLocale('en')
      }
    })

    it('verified, but the verification is no longer valid once the look is over: the message says that, not that the person did not verify', async () => {
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp: stepUpFor() })
      await runRestSet(PLAIN_SET, ctx, undefined, {
        lookAgain: () => {
          clearStepUpCredentials()
          return Promise.resolve(undefined)
        },
        reopen: null,
      })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(errorOf(ctx).map(({ description }) => description)).toEqual(['The verification was no longer valid when the rest was about to be sent. 1 of 2 steps is done and stays. Still to do: configmaps other.'])
    })

    it('the verification is not possible for this person: the message does not say that they did not complete it', async () => {
      serve([() => response(200, {}), () => response(403, demand)])
      const ctx = makeCtx({
        confirm: confirmThen((request) => {
          request.onNotPossible?.()
          return false
        }),
        stepUp: stepUpFor(),
      })
      await runRestSet(PLAIN_SET, ctx, undefined, { reopen: null })

      expect(errorOf(ctx).map(({ description }) => description)).toEqual(['The verification wasn’t possible, so the rest wasn’t sent. 1 of 2 steps is done and stays. Still to do: configmaps other.'])
    })

    it('someone else signs in during the look: the rest is not sent, and the set says why', async () => {
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ confirm: personWhoVerifies(), stepUp })
      const results = await runRestSet(PLAIN_SET, ctx, undefined, {
        lookAgain: () => {
          signIn('other@example.com')
          holdCredential(cred({ username: 'other@example.com' }))
          return Promise.resolve(undefined)
        },
        reopen: null,
      })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(results?.map(({ ok }) => ok)).toEqual([true, false])
      expect(stepUp.require).not.toHaveBeenCalled()
      expect(errorOf(ctx).map(({ description }) => description)).toEqual(['Step 2 of 2 wasn’t sent: someone else signed in on this browser. 1 step was already done and stays.'])
    })

    it('a set confined to the preview namespace has no dialog of its own: the verification is asked for with what is done', async () => {
      const ops: WriteOp[] = ['one', 'two'].map((name) => ({ path: `/call?resource=configmaps&apiVersion=v1&name=${name}&namespace=krateo-preview`, payload: { metadata: { name, namespace: 'krateo-preview' } }, verb: 'PATCH' }))
      const fetchMock = serve([() => response(200, {}), () => response(403, demand)])
      const stepUp = stepUpFor()
      const ctx = makeCtx({ stepUp })
      await runRestSet(ops, ctx, undefined, { skipConfirmForSandbox: 'krateo-preview' })

      expect(writes(fetchMock)).toHaveLength(2)
      expect(ctx.confirm).not.toHaveBeenCalled()
      expect(stepUp.require).toHaveBeenCalledTimes(1)
      expect(stepUp.require).toHaveBeenCalledWith(expect.objectContaining({ acr: 'gold', action: null, applied: 1 }))
    })
  })

  it.each([['confirmed', true], ['with a gated op and no verification', false]])('someone else signed in while the FIRST dialog was open (%s): the new person is asked nothing, and nothing is read or sent', async (_what, held) => {
    if (held) { holdCredential(cred()) }
    const fetchMock = serve([])
    const stepUp = stepUpFor()
    const beforeSend = vi.fn(() => Promise.resolve(true))
    const supportsCallProvenance = vi.fn(() => Promise.resolve(false))
    const ctx = makeCtx({
      confirm: vi.fn(() => {
        signIn('other@example.com')
        return Promise.resolve(true)
      }),
      stepUp,
      supportsCallProvenance,
    })
    const results = await runRestSet(SET, ctx, undefined, { beforeSend, reopen })

    expect(results?.map(({ index, ok }) => [index, ok])).toEqual([[0, false]])
    expect(writes(fetchMock)).toHaveLength(0)
    expect(stepUp.require).not.toHaveBeenCalled()
    expect(beforeSend).not.toHaveBeenCalled()
    expect(supportsCallProvenance).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).toHaveBeenCalledWith({ description: 'Step 1 of 2 wasn’t sent: someone else signed in on this browser. Nothing was changed. The last step was not run either.', message: 'The change was not made' })
  })
})
