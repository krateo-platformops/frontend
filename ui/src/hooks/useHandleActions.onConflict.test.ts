import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { PROVENANCE_HEADER } from './callProvenance'
import { dispatchAction, type ActionContext } from './useHandleActions'

// eslint-disable-next-line no-template-curly-in-string
const SAME = '${ (.shown.data | fromjson) == .current.data }'
// The catalog's English text (the real translator runs in these tests).
const SENTENCE = 'Somebody changed this in the meantime. Nothing was saved. Check the current values and try again.'
// eslint-disable-next-line no-template-curly-in-string
const WHAT = '${ (.shown.data | fromjson).a + " -> " + .current.data.a }'

const makeCtx = (over: Partial<ActionContext> = {}): ActionContext => ({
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
  // The real jq is not here: the two expressions this file uses are answered from the input they get.
  resolveJq: vi.fn((expression: string, input: Record<string, unknown>) => {
    const { current, shown } = input as { current?: { data: { a: string } }; shown?: { data: string } }
    if (expression === SAME) { return Promise.resolve(JSON.stringify(current?.data) === shown?.data) }
    if (expression === WHAT) { return Promise.resolve(`${(JSON.parse(shown?.data ?? '{}') as { a?: string }).a} -> ${current?.data.a}`) }
    return Promise.resolve(expression)
  }),
  setActionExtras: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(true),
  ...over,
})

const refs = { items: [
  { allowed: true, id: 'ref', path: '/call/cm', payload: {}, verb: 'PATCH' as const },
  { allowed: true, id: 'read', path: '/call/cm-read', payload: {}, verb: 'GET' as const },
] }
const body = { data: { a: '2' }, metadata: { resourceVersion: '5' } }
const conflictOption = { reread: 'read', shown: { data: '{"a":"1"}' }, unchanged: SAME }

type Reply = { body: unknown; status: number }
interface Sent { body: unknown; headers: Record<string, string>; method: string; url: string }
/** Answers the requests in order, and keeps what was asked. */
const serve = (...replies: Reply[]): Sent[] => {
  const sent: Sent[] = []
  vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit) => {
    sent.push({ body: typeof init.body === 'string' ? JSON.parse(init.body) as unknown : undefined, headers: init.headers as Record<string, string>, method: String(init.method), url })
    const reply = replies[sent.length - 1] ?? { body: {}, status: 500 }
    return Promise.resolve({ headers: new Headers(), ok: reply.status < 300, status: reply.status, text: () => Promise.resolve(JSON.stringify(reply.body)) } as unknown as Response)
  }))
  return sent
}
const writes = (sent: Sent[]) => sent.filter(({ method }) => method === 'PATCH')

const run = async (action: Record<string, unknown>, ctx = makeCtx()) => {
  await dispatchAction(restAction({ headers: ['Content-Type: application/merge-patch+json'], payload: body, ...action }), { resourcesRefs: refs }, ctx)
  return ctx
}
const conflict = { body: { code: 409, message: 'the object has been modified', reason: 'Conflict' }, status: 409 }
const nowObject = (value: string, version = '9') => ({ body: { data: { a: value }, metadata: { resourceVersion: version } }, status: 200 })
const ok = { body: { data: { a: '2' }, metadata: { resourceVersion: '10' } }, status: 200 }

afterEach(() => { vi.unstubAllGlobals() })

describe('onConflict on a rest action', () => {
  it('unchanged: one repeat with the new resourceVersion and nothing else changed, then the normal success', async () => {
    const sent = serve(conflict, nowObject('1'), ok)
    const ctx = await run({ onConflict: conflictOption })
    expect(sent.map(({ method }) => method)).toEqual(['PATCH', 'GET', 'PATCH'])
    expect(sent[1].url).toBe('http://sp/call/cm-read')
    expect(writes(sent).map(({ body: sentBody }) => sentBody)).toEqual([body, { ...body, metadata: { resourceVersion: '9' } }])
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
  })

  it('changed: stops, writes once, says so in the catalog sentence, and the page reads again', async () => {
    const sent = serve(conflict, nowObject('other'))
    const ctx = await run({ onConflict: conflictOption })
    expect(writes(sent)).toHaveLength(1)
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(JSON.stringify((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0])).toContain(SENTENCE)
    expect(ctx.invalidateQueries).toHaveBeenCalled()
  })

  it('the action\'s own errorMessage wins over the sentence', async () => {
    serve(conflict, nowObject('other'))
    const ctx = await run({ errorMessage: 'Reload the rollout first.', onConflict: conflictOption })
    const shown = JSON.stringify((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0])
    expect(shown).toContain('Reload the rollout first.')
    expect(shown).not.toContain(SENTENCE)
  })

  it('onErrorSetExtras read .shown and .current, so a chart can say what changed', async () => {
    serve(conflict, nowObject('other'))
    const ctx = await run({ onConflict: conflictOption, onErrorSetExtras: { probeWhat: WHAT } })
    expect(ctx.setActionExtras).toHaveBeenCalledWith({ probeWhat: '1 -> other' })
  })

  it('the object cannot be read: stops, no second write', async () => {
    const sent = serve(conflict, { body: { code: 403 }, status: 403 })
    const ctx = await run({ onConflict: conflictOption })
    expect(writes(sent)).toHaveLength(1)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('a second 409 stops: exactly two writes', async () => {
    const sent = serve(conflict, nowObject('1'), conflict)
    const ctx = await run({ onConflict: conflictOption })
    expect(writes(sent)).toHaveLength(2)
    expect(sent).toHaveLength(3)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('both attempts are in the log: the refused one and the repeat each carry their own provenance header', async () => {
    const sent = serve(conflict, nowObject('1'), ok)
    await run({ onConflict: conflictOption }, makeCtx({ provenanceEnabled: true }))
    const attempts = writes(sent)
    expect(attempts).toHaveLength(2)
    for (const attempt of attempts) { expect(Object.keys(attempt.headers)).toContain(PROVENANCE_HEADER) }
    expect(attempts[0].body).not.toEqual(attempts[1].body)
  })

  it('without onConflict a 409 behaves as it always did: one write, the error', async () => {
    const sent = serve(conflict)
    const ctx = await run({})
    expect(sent).toHaveLength(1)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('a write with no resourceVersion: onConflict does not fire, today\'s error is shown (a 409 can be "already exists")', async () => {
    const sent = serve(conflict, nowObject('1'), ok)
    const ctx = await run({ onConflict: conflictOption, payload: { data: { a: '2' } } })
    expect(sent).toHaveLength(1)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(JSON.stringify((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0])).not.toContain(SENTENCE)
  })
})
