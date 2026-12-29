/**
 * The awaited event that the stream did not deliver: `GET /events` is read when the stream reopens and once before
 * giving up. An event that was there before the write never passes for the answer, and a list that is not complete
 * never says that the event did not come.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import type { EventScope } from './sseClient'
import { dispatchAction, type ActionContext } from './useHandleActions'

const stream = { open: (_info: { reopened: boolean }) => undefined as void }
/** What the stream announces when it opens; `null`: it never opens. */
let announced: EventScope | null = { kind: 'all' }

const makeCtx = (): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  eventsReadUrl: 'http://read',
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
  resolveJq: vi.fn((expr: string) => Promise.resolve(`jq:${expr}`)),
  setLoading: vi.fn(),
  subscribeSse: (_url, _topic, subscriber) => {
    stream.open = (info) => {
      if (announced) { subscriber.onOpen?.({ ...info, scope: announced }) }
    }
    queueMicrotask(() => { stream.open({ reopened: false }) })
    return () => undefined
  },
  supportsCallProvenance: () => Promise.resolve(false),
})

const ready = (count: number) => ({ count, involvedObject: { uid: 'U' }, metadata: { uid: 'e1' }, reason: 'Ready' })

const isRead = (call: string) => call.startsWith('GET http://read/events?')
/** What the next `GET /events` calls answer (the last one again after that); the writes answer with the object `U`. */
const serve = (...answers: (unknown[] | { rows: unknown[]; status: string })[]) => {
  const calls: string[] = []
  let reads = 0
  vi.stubGlobal('fetch', vi.fn((url: string, init?: RequestInit) => {
    calls.push(`${init?.method ?? 'GET'} ${url}`)
    if (url.startsWith('http://read/events?')) {
      const given = answers[Math.min(reads, answers.length - 1)]
      const { rows, status } = Array.isArray(given) ? { rows: given, status: 'complete' } : given
      reads += 1
      return Promise.resolve({ headers: new Headers({ 'X-Events-Status': status }), json: () => Promise.resolve(rows), ok: true } as unknown as Response)
    }
    return Promise.resolve({ ok: true, text: () => Promise.resolve('{"metadata":{"namespace":"team-a","uid":"U"}}') } as unknown as Response)
  }))
  return calls
}

const run = async (ctx: ActionContext, verb: 'POST' | 'PATCH', timeout = 0.05) => {
  const action: WidgetAction = { headers: [], id: 'a', onEventNavigateTo: { eventReason: 'Ready', timeout, url: '/done' }, resourceRefId: 'ref', type: 'rest' }
  const resourcesRefs: ResourcesRefs = { items: [{ allowed: true, id: 'ref', path: '/api/x', payload: {}, verb }] }
  await dispatchAction(action, { resourcesRefs }, ctx)
}
const wait = (ms = 0) => new Promise((resolve) => { setTimeout(resolve, ms) })

afterEach(() => {
  announced = { kind: 'all' }
  vi.unstubAllGlobals()
})

describe('the awaited event is asked for', () => {
  it('when the stream reopens: the event published meanwhile ends the wait', async () => {
    serve([ready(1)])
    const ctx = makeCtx()
    await run(ctx, 'POST', 30)
    stream.open({ reopened: true })
    await wait(10)
    expect(ctx.navigate).toHaveBeenCalledWith('/done')
  })

  it('not on the first open', async () => {
    const calls = serve([ready(1)])
    const ctx = makeCtx()
    await run(ctx, 'POST', 30)
    stream.open({ reopened: false })
    await wait(10)
    expect(calls.filter(isRead)).toHaveLength(0)
  })

  it('once before giving up, and then says nothing is wrong', async () => {
    serve([ready(1)])
    const ctx = makeCtx()
    await run(ctx, 'POST')
    await wait(120)
    expect(ctx.navigate).toHaveBeenCalledWith('/done')
    expect(ctx.notification.warning).not.toHaveBeenCalled()
  })

  it('and when it is not there, the person is told it is not confirmed yet', async () => {
    const calls = serve([])
    const ctx = makeCtx()
    await run(ctx, 'POST')
    await wait(120)
    expect(calls.filter(isRead)).toEqual(['GET http://read/events?limit=200&reason=Ready&involved_object_uid=U'])
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
    expect(ctx.navigate).not.toHaveBeenCalled()
  })

  it('an event from before the write is not the answer; the same one happening again is', async () => {
    const calls = serve([ready(1)], [ready(1)])
    const ctx = makeCtx()
    await run(ctx, 'PATCH')
    await wait(120)
    expect(calls[0]).toBe('GET http://read/events?limit=200&reason=Ready')
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)

    serve([ready(1)], [ready(2)])
    const again = makeCtx()
    await run(again, 'PATCH')
    await wait(120)
    expect(again.navigate).toHaveBeenCalledWith('/done')
  })

  it('a row for another object or reason is not the answer: the rows are compared here too', async () => {
    serve([{ ...ready(1), involvedObject: { uid: 'other' } }, { ...ready(2), reason: 'Else' }])
    const ctx = makeCtx()
    await run(ctx, 'POST')
    await wait(120)
    expect(ctx.navigate).not.toHaveBeenCalled()
  })

  it.each(['partial', 'timeout', ''])('a list that says "%s" is not a "did not come": it could not be read', async (status) => {
    serve({ rows: [], status })
    const ctx = makeCtx()
    await run(ctx, 'POST')
    await wait(120)
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: 'It was accepted, but whether a confirmation arrived could not be read. Check its page before sending it again.' }))
  })

  it('earlier events that could not all be read: nothing is taken from the list afterwards', async () => {
    serve({ rows: [], status: 'partial' }, [ready(1)])
    const ctx = makeCtx()
    await run(ctx, 'PATCH')
    await wait(120)
    expect(ctx.navigate).not.toHaveBeenCalled()
    expect(ctx.notification.warning).toHaveBeenCalledTimes(1)
  })

  const UNREAD = 'It was accepted, but whether a confirmation arrived could not be read. Check its page before sending it again.'
  const NOT_COME = expect.stringContaining('no confirmation arrived') as unknown as string

  it.each<[string, EventScope | null, string]>([
    ['no right to read events', { kind: 'none' }, UNREAD],
    ['rights elsewhere only', { kind: 'namespaces', namespaces: ['team-b'] }, UNREAD],
    ['a stream that never opened', null, UNREAD],
    ['rights on the namespace', { kind: 'namespaces', namespaces: ['team-a'] }, NOT_COME],
  ])('%s: an empty complete list is worded by what the person may see', async (_name, scope, said) => {
    announced = scope
    serve([])
    const ctx = makeCtx()
    await run(ctx, 'POST')
    await wait(120)
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: said }))
  })

  it('a refused read is "could not be read"', async () => {
    vi.stubGlobal('fetch', vi.fn((url: string) => Promise.resolve(url.startsWith('http://read/')
      ? { headers: new Headers(), json: () => Promise.resolve({ message: 'forbidden' }), ok: false }
      : { ok: true, text: () => Promise.resolve('{"metadata":{"namespace":"team-a","uid":"U"}}') }) as unknown as Promise<Response>))
    const ctx = makeCtx()
    await run(ctx, 'POST')
    await wait(120)
    expect(ctx.notification.warning).toHaveBeenCalledWith(expect.objectContaining({ description: UNREAD }))
  })
})
