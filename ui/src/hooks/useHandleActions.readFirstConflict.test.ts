/**
 * `readFirst` and `onConflict` on ONE rest action. The order is: read, check, confirmation window, read again (and compare),
 * write; when the write is refused with 409, `onConflict` reads the object again and, when nothing the page showed changed,
 * sends once more. A stop at any point before the write sends nothing.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq-override DSL). */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import { dispatchAction, type ActionContext } from './useHandleActions'

const HOLDS = '${ .read.thing.metadata.uid == "ua" }'
const SAME = '${ (.shown.data | fromjson) == .current.data }'
const READ_PATH = '/call?resource=things&name=a'
const NOT_READABLE = 'not-readable'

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
  resolveJq: vi.fn((expression: string, input: Record<string, unknown>) => {
    const { current, read, shown } = input as { current?: { data: unknown }; read?: { thing?: { metadata: { uid: string } } }; shown?: { data: string } }
    if (expression === HOLDS) { return Promise.resolve(read?.thing?.metadata.uid === 'ua') }
    if (expression === SAME) { return Promise.resolve(JSON.stringify(current?.data) === shown?.data) }

    return Promise.resolve(expression)
  }),
  setActionExtras: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

const refs = { items: [
  { allowed: true, id: 'ref', path: '/call/cm', payload: {}, verb: 'PATCH' as const },
  { allowed: true, id: 'read', path: '/call/cm-read', payload: {}, verb: 'GET' as const },
] }
const body = { data: { a: '2' }, metadata: { resourceVersion: '5' } }
const action = restAction({
  headers: ['Content-Type: application/merge-patch+json'],
  onConflict: { reread: 'read', shown: { data: '{"a":"1"}' }, unchanged: SAME },
  payload: body,
  readFirst: { mustHold: [{ that: HOLDS }], reads: [{ name: 'thing', path: READ_PATH }] },
})

interface Sent { method: string; url: string }
/** What the "thing" answers on its first read, its second, and so on (the last answer repeats); the PATCH answers come in order. */
const serve = (things: string[], patches: Array<{ body: unknown; status: number }>) => {
  const sent: Sent[] = []
  let thingReads = 0
  let patchCount = 0
  vi.stubGlobal('fetch', vi.fn((url: string, init: RequestInit) => {
    const method = String(init.method)
    sent.push({ method, url })
    const respond = (status: number, answer: unknown) => Promise.resolve({ headers: new Headers(), ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(answer)) } as unknown as Response)
    if (url.endsWith(READ_PATH)) {
      const uid = things[Math.min(thingReads, things.length - 1)]
      thingReads += 1

      return uid === NOT_READABLE ? respond(404, { kind: 'Status', reason: 'NotFound' }) : respond(200, { metadata: { name: 'a', uid } })
    }
    if (url.endsWith('/call/cm-read')) { return respond(200, { data: { a: '1' }, metadata: { resourceVersion: '9' } }) }
    const reply = patches[patchCount] ?? { body: {}, status: 500 }
    patchCount += 1

    return respond(reply.status, reply.body)
  }))

  return sent
}
const conflict = { body: { code: 409, message: 'the object has been modified', reason: 'Conflict' }, status: 409 }
const ok = { body: { data: { a: '2' }, metadata: { resourceVersion: '10' } }, status: 200 }
const writesOf = (sent: Sent[]) => sent.filter(({ method }) => method === 'PATCH')

afterEach(() => { vi.unstubAllGlobals() })

describe('readFirst and onConflict on one action', () => {
  it('both hold: read, confirm, read again, the write is refused as changed, the object is read again, what is read first is read again, and the write is sent once more', async () => {
    const sent = serve(['ua'], [conflict, ok])
    const ctx = makeCtx()

    await dispatchAction(action, { resourcesRefs: refs }, ctx)

    expect(sent.map(({ method, url }) => `${method} ${url.replace('http://sp', '')}`)).toEqual([
      `GET ${READ_PATH}`, `GET ${READ_PATH}`, 'PATCH /call/cm', 'GET /call/cm-read', `GET ${READ_PATH}`, 'PATCH /call/cm',
    ])
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
  })

  it('what mustHold reads is no longer so when it is read again before the send: nothing is written, and the object is not read for a conflict', async () => {
    const sent = serve(['ua', 'replaced'], [conflict, ok])
    const ctx = makeCtx()

    await dispatchAction(action, { resourcesRefs: refs }, ctx)

    expect(writesOf(sent)).toHaveLength(0)
    expect(sent.map(({ url }) => url.replace('http://sp', ''))).toEqual([READ_PATH, READ_PATH])
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('the first check fails: the person is not asked and nothing is sent', async () => {
    const sent = serve(['replaced'], [ok])
    const ctx = makeCtx()

    await dispatchAction(action, { resourcesRefs: refs }, ctx)

    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(sent).toHaveLength(1)
    expect(writesOf(sent)).toHaveLength(0)
  })

  it('a declined confirmation: one read, nothing written', async () => {
    const sent = serve(['ua'], [ok])
    const ctx = makeCtx({ confirm: vi.fn(() => Promise.resolve(false)) })

    await dispatchAction(action, { resourcesRefs: refs }, ctx)

    expect(sent).toHaveLength(1)
    expect(writesOf(sent)).toHaveLength(0)
  })

  it('the object changed under the page when the write was refused: written once, not repeated, no success', async () => {
    const sent = serve(['ua'], [conflict, ok])
    const ctx = makeCtx({ resolveJq: vi.fn((expression: string) => Promise.resolve(({ [HOLDS]: true, [SAME]: false } as Record<string, unknown>)[expression] ?? expression)) })

    await dispatchAction(action, { resourcesRefs: refs }, ctx)

    expect(writesOf(sent)).toHaveLength(1)
    expect(ctx.notification.success).not.toHaveBeenCalled()
  })

  it('the repeat is a write: what mustHold reads is no longer so when the repeat is about to be sent, so only the first write was made', async () => {
    const sent = serve(['ua', 'ua', 'replaced'], [conflict, ok])
    const ctx = makeCtx()

    await dispatchAction(action, { resourcesRefs: refs }, ctx)

    expect(writesOf(sent)).toHaveLength(1)
    expect(sent.map(({ url }) => url.replace('http://sp', ''))).toEqual([READ_PATH, READ_PATH, '/call/cm', '/call/cm-read', READ_PATH])
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
  })

  it('the repeat is a write: a read that fails right before it means only the first write was made', async () => {
    const sent = serve(['ua', 'ua', NOT_READABLE], [conflict, ok])
    const ctx = makeCtx()

    await dispatchAction(action, { resourcesRefs: refs }, ctx)

    expect(writesOf(sent)).toHaveLength(1)
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledTimes(1)
  })

  it('an action without readFirst repeats as before: nothing else is read', async () => {
    const sent = serve(['ua'], [conflict, ok])
    const ctx = makeCtx()

    await dispatchAction({ ...action, readFirst: undefined }, { resourcesRefs: refs }, ctx)

    expect(sent.map(({ method }) => method)).toEqual(['PATCH', 'GET', 'PATCH'])
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
  })
})
