// @vitest-environment jsdom
/**
 * `readFirst` on a rest action: the action reads what it depends on, checks it, builds what it sends from the answers,
 * and reads AGAIN right before the first write. Exercised through dispatchAction (single write, `ops`, `fanOutPath`) with
 * a fully-mocked ActionContext and a small fake server whose answers the tests change while an action is open.
 *
 * Proves, for every shape of write:
 *   - the answers feed what is sent (`.read.<name>`, `.index` for a fan-out write);
 *   - ALL OR NOTHING: a read that is not 2xx, one failing pick of many, a `mustHold` that is not exactly `true`: nothing
 *     is asked, nothing is sent, and one sentence is shown; never a fallback to the loaded values;
 *   - the second read happens after the confirmation and the second factor, and what changed since the person confirmed
 *     stops the send with its own sentence;
 *   - `{now}` does not make a body "different" from the one confirmed;
 *   - a path that is not `/call?…` or a wrong list is refused before anything is read.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq-override DSL). */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { t } from '../i18n'
import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }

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
  resolveJq: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

// ---- a fake server: things by name, each with a uid that a test may change while an action is open ----
/** A confirm / check that does something first (one statement a line), then says yes. */
const yesAfter = (act: () => unknown) => vi.fn(async () => {
  await Promise.resolve(act())

  return true
})
type Thing = { uid: string }
const makeServer = (things: Record<string, Thing | undefined>) => {
  const writes: Array<{ body: Record<string, unknown>; url: string }> = []
  const reads: string[] = []
  const state = { failReadsAfter: Infinity, things }
  const fetchMock = vi.fn((url: string, init?: { body?: string; method?: string }, _trace?: unknown) => {
    const respond = (ok: boolean, status: number, body: unknown) => Promise.resolve({ ok, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)
    if (init?.method === 'GET') {
      reads.push(url)
      const name = new URL(url).searchParams.get('name') ?? ''
      const thing = state.things[name]
      if (reads.length > state.failReadsAfter || !thing) { return respond(false, 404, { kind: 'Status', reason: 'NotFound' }) }

      return respond(true, 200, { metadata: { name, uid: thing.uid } })
    }
    writes.push({ body: JSON.parse(init?.body ?? '{}') as Record<string, unknown>, url })

    return respond(true, 201, { metadata: { name: 'x', uid: 'new' } })
  })
  vi.stubGlobal('fetch', fetchMock)

  return { fetchMock, reads, state, writes }
}

// ---- the stand-in for snowplow's /jq: the few expressions these tests use ----
type Vals = { index?: number; json: { things?: string[]; thing?: string; uids?: Record<string, string> }; read?: { thing?: { metadata: { uid: string } }; things?: Array<{ metadata: { uid: string } }> } }
const EXPR = {
  eachPath: '${ "/call?resource=things&name=" + .json.things }',
  holdsAlways: '${ true }',
  holdsMany: '${ every pick is the one picked }',
  holdsOne: '${ .read.thing.metadata.uid == .json.uids[.json.thing] }',
  holdsPicked: '${ any(.read.things[]; .metadata.name == .json.thing) }',
  name: '${ .json.thing }',
  nameOfElement: '${ .json.things }',
  onePath: '${ "/call?resource=things&name=" + .json.thing }',
  uidMany: '${ .read.things[.index].metadata.uid }',
  uidOne: '${ .read.thing.metadata.uid }',
} as const
const jq = (expression: string, vals: Record<string, unknown>): Promise<unknown> => {
  const view = vals as unknown as Vals
  switch (expression) {
    case EXPR.eachPath: return Promise.resolve(`/call?resource=things&name=${String(view.json.things)}`)
    case EXPR.onePath: return Promise.resolve(`/call?resource=things&name=${String(view.json.thing)}`)
    case EXPR.holdsOne: return Promise.resolve(view.read?.thing?.metadata.uid === view.json.uids?.[view.json.thing ?? ''])
    case EXPR.holdsMany: return Promise.resolve((view.read?.things ?? []).every((entry, position) => entry.metadata.uid === view.json.uids?.[(view.json.things ?? [])[position]]))
    case EXPR.holdsAlways: return Promise.resolve(true)
    case EXPR.holdsPicked: return Promise.resolve((view.read?.things ?? []).some((entry) => (entry as { metadata: { name?: string } }).metadata.name === view.json.thing))
    case EXPR.name: return Promise.resolve(view.json.thing)
    case EXPR.nameOfElement: return Promise.resolve(view.json.things)
    case EXPR.uidOne: return Promise.resolve(view.read?.thing?.metadata.uid)
    case EXPR.uidMany: return Promise.resolve(view.read?.things?.[view.index ?? -1]?.metadata.uid)
    default: return Promise.reject(new Error(`unexpected expression ${expression}`))
  }
}

const ref = { allowed: true, id: 'create', path: '/call?resource=things&namespace=ns&name=placeholder', payload: {}, verb: 'POST' as const }
const refs = (): ResourcesRefs => ({ items: [ref] })

const single = (over: Partial<RestAction> = {}): RestAction => ({
  headers: [],
  id: 'a1',
  payloadToOverride: [{ name: 'metadata.name', value: EXPR.name }, { name: 'metadata.namespace', value: 'ns' }, { name: 'spec.uid', value: EXPR.uidOne }],
  readFirst: { mustHold: [{ that: EXPR.holdsOne }], reads: [{ name: 'thing', path: EXPR.onePath }] },
  resourceRefId: 'create',
  type: 'rest',
  ...over,
})
const SINGLE_VALUES = { thing: 'a', uids: { a: 'ua', b: 'ub' } }

describe('readFirst on a single write', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('reads, builds what it sends from the answer, confirms, reads AGAIN, then sends', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    const order: string[] = []
    const ctx = makeCtx({ confirm: yesAfter(() => order.push('confirm')), resolveJq: vi.fn(jq) })
    const base = server.fetchMock.getMockImplementation()!
    server.fetchMock.mockImplementation((url: string, init?: { body?: string; method?: string }) => base(url, init, order.push(init?.method ?? 'GET')))

    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(order).toEqual(['GET', 'confirm', 'GET', 'POST'])
    expect(server.writes).toHaveLength(1)
    expect((server.writes[0].body as { spec: { uid: string } }).spec.uid).toBe('ua')
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('reads with the person\'s own token, and only a GET', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ getAccessToken: vi.fn(() => 'person-token'), resolveJq: vi.fn(jq) }))

    const readCalls = server.fetchMock.mock.calls.filter((call) => (call[1] as { method?: string }).method === 'GET')
    expect(readCalls).toHaveLength(2)
    for (const call of readCalls) {
      expect((call[1] as { headers: Record<string, string> }).headers.Authorization).toBe('Bearer person-token')
      expect(String(call[0])).toMatch(/^http:\/\/sp\/call\?/)
    }
  })

  it('mustHold that is not exactly true: nothing is asked and nothing is sent, with its own sentence', async () => {
    const server = makeServer({ a: { uid: 'replaced' } })
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx({ confirm, resolveJq: vi.fn(jq) })
    const action = single({ readFirst: { mustHold: [{ message: 'The thing was replaced. Reload.', that: EXPR.holdsOne }], reads: [{ name: 'thing', path: EXPR.onePath }] } })

    await dispatchAction(action, { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(confirm).not.toHaveBeenCalled()
    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: 'The thing was replaced. Reload.' }))
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('without its own words, a mustHold that fails says the generic sentence', async () => {
    const server = makeServer({ a: { uid: 'replaced' } })
    const ctx = makeCtx({ resolveJq: vi.fn(jq) })

    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.must-hold') }))
  })

  it.each([
    ['mustHold gives false', 'false-ish'],
    ['mustHold is text, not an expression', 'text'],
    ['mustHold cannot be evaluated', 'throws'],
  ])('%s: nothing is sent', async (_name, kind) => {
    const server = makeServer({ a: { uid: 'ua' } })
    const mustHolds: Record<string, string> = { text: 'true', throws: '${ .nonsense }' }
    const mustHold = mustHolds[kind] ?? '${ 1 == 2 }'
    const resolveJq = vi.fn((expression: string, vals: Record<string, unknown>) => (expression === '${ 1 == 2 }' ? Promise.resolve(false) : jq(expression, vals)))

    await dispatchAction(single({ readFirst: { mustHold: [{ that: mustHold }], reads: [{ name: 'thing', path: EXPR.onePath }] } }), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq }))

    expect(server.writes).toHaveLength(0)
  })

  it('the checks are made in order and the first that does not hold speaks with its own words', async () => {
    const server = makeServer({ a: { uid: 'replaced' } })
    const ctx = makeCtx({ resolveJq: vi.fn(jq) })
    const checks = [
      { message: 'First holds.', that: EXPR.holdsAlways },
      { message: 'The thing was replaced.', that: EXPR.holdsOne },
      { message: 'Never reached.', that: EXPR.holdsOne },
    ]

    await dispatchAction(single({ readFirst: { mustHold: checks, reads: [{ name: 'thing', path: EXPR.onePath }] } }), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: 'The thing was replaced.' }))
  })

  it('a message key whose parameters hold a jq is worked out when the check fails, so the sentence can name what was read', async () => {
    const server = makeServer({ a: { uid: 'replaced' } })
    const ctx = makeCtx({ resolveJq: vi.fn(jq) })
    const check = { message: 'fallback', messageKey: 'app.settings.access-share.conflict', messageParams: { subject: EXPR.name }, that: EXPR.holdsOne }

    await dispatchAction(single({ readFirst: { mustHold: [check], reads: [{ name: 'thing', path: EXPR.onePath }] } }), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(server.writes).toHaveLength(0)
    expect(JSON.stringify(vi.mocked(ctx.notification.error).mock.calls)).toContain('a already has access')
  })

  it('a check whose `that` is not an expression stops the action', async () => {
    const server = makeServer({ a: { uid: 'ua' } })

    await dispatchAction(single({ readFirst: { mustHold: [{ that: 'true' }], reads: [{ name: 'thing', path: EXPR.onePath }] } }), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))

    expect(server.writes).toHaveLength(0)
  })

  it('a read that is not 2xx: nothing is sent, one sentence, never the loaded values', async () => {
    const server = makeServer({})
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx({ confirm, resolveJq: vi.fn(jq) })

    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(confirm).not.toHaveBeenCalled()
    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.must-hold') }))
  })

  it('an answer that is not JSON, or a network failure: nothing is sent', async () => {
    const writes: unknown[] = []
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { method?: string }) => {
      if (init?.method === 'GET') { return Promise.resolve({ ok: true, status: 200, text: () => Promise.resolve('<html>') } as unknown as Response) }
      writes.push(1)

      return Promise.resolve({ ok: true, status: 201, text: () => Promise.resolve('{}') } as unknown as Response)
    }))
    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))
    expect(writes).toHaveLength(0)

    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { method?: string }) => (init?.method === 'GET' ? Promise.reject(new TypeError('offline')) : (writes.push(1), Promise.resolve({ ok: true, text: () => Promise.resolve('{}') } as unknown as Response)))))
    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))
    expect(writes).toHaveLength(0)
  })

  it('what changed while the person was confirming stops the send, and says so', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    // The object is replaced while the confirmation is open.
    const confirm = yesAfter(() => { server.state.things = { a: { uid: 'ua-new' } } })
    const ctx = makeCtx({ confirm, resolveJq: vi.fn(jq) })
    // mustHold would still say true if it were compared with a fresh pick; here the picked uid is the old one, so it is the second mustHold that stops.
    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(confirm).toHaveBeenCalledTimes(1)
    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.changed') }))
  })

  it('a change that mustHold does not see still stops the send when what would be sent differs', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    const confirm = yesAfter(() => { server.state.things = { a: { uid: 'ua2' } } })
    // No mustHold at all: the only guard is that the second build differs from the confirmed one.
    const action = single({ readFirst: { reads: [{ name: 'thing', path: EXPR.onePath }] } })
    await dispatchAction(action, { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ confirm, resolveJq: vi.fn(jq) }))

    expect(server.writes).toHaveLength(0)
  })

  it('the second read failing stops the send', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    server.state.failReadsAfter = 1
    const ctx = makeCtx({ resolveJq: vi.fn(jq) })

    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.changed') }))
  })

  it('a declined confirmation sends nothing and reads only once', async () => {
    const server = makeServer({ a: { uid: 'ua' } })

    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ confirm: vi.fn(() => Promise.resolve(false)), resolveJq: vi.fn(jq) }))

    expect(server.reads).toHaveLength(1)
    expect(server.writes).toHaveLength(0)
  })

  it('{now} in a body does not make the second build "different"', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    vi.useFakeTimers()
    try {
      vi.setSystemTime(new Date('2026-01-01T00:00:00Z'))
      const confirm = yesAfter(() => vi.setSystemTime(new Date('2026-01-01T00:05:00Z')))
      const base = single()
      const action = single({ payloadToOverride: [...(base.payloadToOverride ?? []), { name: 'metadata.annotations.at', value: '{now}' }] })

      await dispatchAction(action, { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ confirm, resolveJq: vi.fn(jq) }))

      expect(server.writes).toHaveLength(1)
      expect(JSON.stringify(server.writes[0].body)).toContain('2026-01-01T00:00:00.000Z')
    } finally {
      vi.useRealTimers()
    }
  })

  it('a path that is not /call? is refused before anything is read', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    const ctx = makeCtx({ resolveJq: vi.fn(jq) })

    await dispatchAction(single({ readFirst: { reads: [{ name: 'thing', path: '/apis/composition.krateo.io/v1/things/a' }] } }), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    expect(server.reads).toHaveLength(0)
    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.bad-setup') }))
  })

  it.each([
    ['an empty list', { reads: [] }],
    ['a name that is not an identifier', { reads: [{ name: 'Bad Name', path: '/call?x=1' }] }],
    ['the same name twice', { reads: [{ name: 'a', path: '/call?x=1' }, { name: 'a', path: '/call?x=2' }] }],
    ['`each` naming a field that is not an array', { reads: [{ each: 'thing', name: 'a', path: '/call?x=1' }] }],
  ])('%s is refused before anything is read', async (_name, readFirst) => {
    const server = makeServer({ a: { uid: 'ua' } })

    await dispatchAction(single({ readFirst } as Partial<RestAction>), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))

    expect(server.reads).toHaveLength(0)
    expect(server.writes).toHaveLength(0)
  })

  it('is refused with an awaited-event navigation', async () => {
    const server = makeServer({ a: { uid: 'ua' } })

    await dispatchAction(single({ onEventNavigateTo: { eventReason: 'x', url: '/y' } }), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))

    expect(server.reads).toHaveLength(0)
    expect(server.writes).toHaveLength(0)
  })

  it('an action without readFirst reads nothing and behaves as before', async () => {
    const server = makeServer({ a: { uid: 'ua' } })
    const action = single({ payloadToOverride: [{ name: 'metadata.name', value: EXPR.name }, { name: 'metadata.namespace', value: 'ns' }], readFirst: undefined })

    await dispatchAction(action, { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))

    expect(server.reads).toHaveLength(0)
    expect(server.writes).toHaveLength(1)
  })
})

// ---- a set: one write per pick, one read per pick ----
const MANY_VALUES = { things: ['a', 'b', 'c'], uids: { a: 'ua', b: 'ub', c: 'uc' } }
const everyThing = { a: { uid: 'ua' }, b: { uid: 'ub' }, c: { uid: 'uc' } }
const fanOut = (over: Partial<RestAction> = {}): RestAction => ({
  fanOutPath: 'things',
  headers: [],
  id: 'a2',
  payloadToOverride: [{ name: 'metadata.name', value: EXPR.nameOfElement }, { name: 'metadata.namespace', value: 'ns' }, { name: 'spec.uid', value: EXPR.uidMany }],
  readFirst: { mustHold: [{ that: EXPR.holdsMany }], reads: [{ each: 'things', name: 'things', path: EXPR.eachPath }] },
  resourceRefId: 'create',
  type: 'rest',
  ...over,
})
const opsOf = (over: Partial<RestAction> = {}): RestAction => ({
  headers: [],
  id: 'a3',
  ops: [{ fanOutPath: 'things', payloadToOverride: [{ name: 'metadata.name', value: EXPR.nameOfElement }, { name: 'metadata.namespace', value: 'ns' }, { name: 'spec.uid', value: EXPR.uidMany }], resourceRefId: 'create' }],
  readFirst: { mustHold: [{ that: EXPR.holdsMany }], reads: [{ each: 'things', name: 'things', path: EXPR.eachPath }] },
  resourceRefId: 'create',
  type: 'rest',
  ...over,
})

describe.each([['fanOutPath', fanOut], ['ops with a fan-out entry', opsOf]])('readFirst with a set: %s', (_label, make) => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('one read per pick, in the picked order; each write is built from its own pick\'s answer', async () => {
    const server = makeServer({ ...everyThing })

    await dispatchAction(make(), { customPayload: MANY_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))

    expect(server.reads.slice(0, 3).map((url) => new URL(url).searchParams.get('name'))).toEqual(['a', 'b', 'c'])
    expect(server.writes.map((write) => (write.body as { spec: { uid: string } }).spec.uid)).toEqual(['ua', 'ub', 'uc'])
  })

  it('ALL OR NOTHING: one pick not readable of three sends nothing, not even for the other two', async () => {
    const server = makeServer({ a: { uid: 'ua' }, c: { uid: 'uc' } })
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx({ confirm, resolveJq: vi.fn(jq) })

    await dispatchAction(make(), { customPayload: MANY_VALUES, resourcesRefs: refs() }, ctx)

    expect(confirm).not.toHaveBeenCalled()
    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.must-hold') }))
  })

  it('ALL OR NOTHING: one pick replaced (mustHold false) sends nothing for any of them', async () => {
    const server = makeServer({ a: { uid: 'ua' }, b: { uid: 'other' }, c: { uid: 'uc' } })

    await dispatchAction(make(), { customPayload: MANY_VALUES, resourcesRefs: refs() }, makeCtx({ resolveJq: vi.fn(jq) }))

    expect(server.writes).toHaveLength(0)
  })

  it('a pick replaced while the person confirms: nothing is sent', async () => {
    const server = makeServer({ ...everyThing })
    const confirm = yesAfter(() => { server.state.things = { ...everyThing, b: { uid: 'ub-new' } } })
    const ctx = makeCtx({ confirm, resolveJq: vi.fn(jq) })

    await dispatchAction(make(), { customPayload: MANY_VALUES, resourcesRefs: refs() }, ctx)

    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.changed') }))
  })

  it('the second read comes after the confirmation and before the first write', async () => {
    const server = makeServer({ ...everyThing })
    const order: string[] = []
    const base = server.fetchMock.getMockImplementation()!
    server.fetchMock.mockImplementation((url: string, init?: { body?: string; method?: string }) => base(url, init, order.push(init?.method ?? 'GET')))
    const ctx = makeCtx({ confirm: yesAfter(() => order.push('confirm')), resolveJq: vi.fn(jq) })

    await dispatchAction(make(), { customPayload: MANY_VALUES, resourcesRefs: refs() }, ctx)

    expect(order).toEqual(['GET', 'GET', 'GET', 'confirm', 'GET', 'GET', 'GET', 'POST', 'POST', 'POST'])
  })
})

// ---- the platform asks for a verification at the SECOND of three writes ----
describe.each([['fanOutPath', fanOut], ['ops with a fan-out entry', opsOf]])('readFirst with a set refused part-way for a verification: %s', (_label, make) => {
  afterEach(() => { vi.unstubAllGlobals() })
  /** With its API version, as every real address has it: the message names the objects that are missing by their resource. */
  const refsOfThings = (): ResourcesRefs => ({ items: [{ ...ref, path: '/call?resource=things&apiVersion=example.com%2Fv1&namespace=ns&name=placeholder' }] })
  /** Refuses the write of `b` until it carries the verification. `whileVerifying` is what happens to the platform meanwhile. */
  const run = async (whileVerifying: (server: ReturnType<typeof makeServer>) => void) => {
    const server = makeServer({ ...everyThing })
    const base = server.fetchMock.getMockImplementation()!
    const sent: string[] = []
    server.fetchMock.mockImplementation((url: string, init?: { body?: string; headers?: Record<string, string>; method?: string }) => {
      if (init?.method === 'GET') { return base(url, init) }
      const { name } = (JSON.parse(init?.body ?? '{}') as { metadata: { name: string } }).metadata
      sent.push(name)
      if (name === 'b' && init?.headers?.Authorization !== 'Bearer verified') {
        return Promise.resolve({ ok: false, status: 403, text: () => Promise.resolve(JSON.stringify({ message: 'krateo:step-up-required acr=gold capability=things.create; Creating a thing', reason: 'Forbidden' })) } as unknown as Response)
      }
      return base(url, init)
    })
    let held = false
    const credential = { acr: 'gold', expiresAt: Date.now() + 60_000, token: 'verified', username: 'ada' }
    const decided = () => (held ? { acr: 'gold', credential, kind: 'held' as const } : { acr: 'gold', kind: 'needed' as const })
    const stepUp = { decide: (_method: string, _url: string, asked?: string) => Promise.resolve(asked ? decided() : { kind: 'open' as const }), recheck: decided, require: vi.fn(() => Promise.resolve()) }
    const confirm = vi.fn((...args: unknown[]) => {
      if (args[4]) {
        held = true
        whileVerifying(server)
      }
      return Promise.resolve(true)
    })
    const ctx = makeCtx({ confirm: confirm as unknown as ActionContext['confirm'], resolveJq: vi.fn(jq), stepUp })
    await dispatchAction(make(), { customPayload: MANY_VALUES, resourcesRefs: refsOfThings() }, ctx)

    return { ctx, sent, server }
  }

  it('nothing changed meanwhile: read once more before the refused write, and the rest is written', async () => {
    const { ctx, sent, server } = await run(() => undefined)

    expect(sent).toEqual(['a', 'b', 'b', 'c'])
    // To build, before the first write, and before the refused one: three picks each.
    expect(server.reads).toHaveLength(9)
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
  })

  it.each([
    ['replaced', { ...everyThing, c: { uid: 'uc-new' } }],
    ['deleted', { a: everyThing.a, c: everyThing.c }],
  ])('a pick %s while the person verified: the rest is not sent, and one message says what is done and missing', async (_what, things) => {
    const { ctx, sent } = await run((server) => { server.state.things = things })

    expect(sent).toEqual(['a', 'b'])
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.set.stopped-changed', { applied: 1, missing: 'things b, things c', total: 3 }), duration: 0 }))
  })
})

describe('readFirst `each` over a field that was not submitted', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const reads: NonNullable<RestAction['readFirst']>['reads'] = [{ each: 'things', name: 'things', path: EXPR.eachPath }]
  const run = async (things: unknown, mustHold: string) => {
    const server = makeServer({ a: { uid: 'ua' }, b: { uid: 'ub' } })
    const resolveJq = vi.fn(jq)
    const ctx = makeCtx({ resolveJq })
    await dispatchAction(single({
      payloadToOverride: [{ name: 'metadata.name', value: EXPR.name }, { name: 'metadata.namespace', value: 'ns' }],
      readFirst: { mustHold: [{ that: mustHold }], reads },
    }), { customPayload: { thing: 'a', ...(things === undefined ? {} : { things }) }, resourcesRefs: refs() }, ctx)
    const seen = resolveJq.mock.calls.find(([expression]) => expression === mustHold)?.[1] as { read: { things: unknown[] } } | undefined

    return { ctx, seen: seen?.read.things, server }
  }

  it.each([
    ['missing', undefined, 0],
    ['empty', [], 0],
    ['two picks', ['a', 'b'], 2],
  ])('%s: one read per element, and `.read.<name>` is a list of as many', async (_name, things, count) => {
    const { seen, server } = await run(things, EXPR.holdsAlways)

    // Read once to build and once more right before the write.
    expect(server.reads).toHaveLength(count * 2)
    expect(seen).toHaveLength(count)
    expect(server.writes).toHaveLength(1)
  })

  it.each([['a text', 'a'], ['null', null], ['an object', { a: 'ua' }]])('%s where the list belongs is a mistake in the action: nothing is read or sent', async (_name, things) => {
    const { ctx, server } = await run(things, EXPR.holdsAlways)

    expect(server.reads).toHaveLength(0)
    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.bad-setup') }))
  })

  it('a check over the empty list that needs one picked value does not hold, so nothing is sent', async () => {
    const { ctx, seen, server } = await run(undefined, EXPR.holdsPicked)

    expect(seen).toEqual([])
    expect(server.writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.must-hold') }))
  })
})

describe('readFirst: a read that is not found is a change, any other failure is a read that failed', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  /** The first `good` reads answer; every read after them gets `status`, or no answer at all. */
  const run = async (status: number | 'offline', good: number) => {
    let reads = 0
    const writes: unknown[] = []
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { method?: string }) => {
      const respond = (code: number, body: unknown) => Promise.resolve({ ok: code < 300, status: code, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)
      if (init?.method !== 'GET') {
        writes.push(1)

        return respond(201, {})
      }
      reads += 1
      if (reads <= good) { return respond(200, { metadata: { name: 'a', uid: 'ua' } }) }

      return status === 'offline' ? Promise.reject(new TypeError('offline')) : respond(status, { kind: 'Status' })
    }))
    const ctx = makeCtx({ resolveJq: vi.fn(jq) })
    await dispatchAction(single(), { customPayload: SINGLE_VALUES, resourcesRefs: refs() }, ctx)

    return { ctx, writes }
  }

  it.each([
    ['before anything is built', 404, 0, 'app.common.actions.read-first.must-hold'],
    ['right before the write', 404, 1, 'app.common.actions.read-first.changed'],
    ['before anything is built', 403, 0, 'app.common.actions.read-first.read-failed'],
    ['right before the write', 403, 1, 'app.common.actions.read-first.read-failed'],
    ['before anything is built', 500, 0, 'app.common.actions.read-first.read-failed'],
    ['right before the write', 500, 1, 'app.common.actions.read-first.read-failed'],
    ['before anything is built', 'offline', 0, 'app.common.actions.read-first.read-failed'],
    ['right before the write', 'offline', 1, 'app.common.actions.read-first.read-failed'],
  ] as const)('%s, a read answered %s says so and sends nothing', async (_name, status, good, key) => {
    const { ctx, writes } = await run(status, good)

    expect(writes).toHaveLength(0)
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t(key) }))
  })
})
