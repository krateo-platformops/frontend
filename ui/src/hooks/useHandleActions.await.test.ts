// @vitest-environment jsdom
/**
 * An `ops` entry with `await` inside a real set, through dispatchAction with a fully-mocked ActionContext and a small fake server.
 *
 * Proves: the set waits between its writes (the write after the wait is sent only once `until` holds, and not while it does
 * not); a stop, a failed read, a wrong set-up send nothing after the wait and say so; an entry that is neither a write nor a
 * wait, or both, sends nothing at all; a wait with no write before it has nothing to wait for and is passed over; the window
 * is told what is going on; and with `readFirst` on the same action the order is: the reads, the confirmation, the reads
 * again, the writes, the wait, the write after it.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq-override DSL). */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { t } from '../i18n'
import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import type { AwaitView } from './awaitWindow'
import { refreshManager } from './refreshSse'
import { dispatchAction, type ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }

const WAIT_PATH = '/call?apiVersion=templates.krateo.io/v1&resource=restactions&name=left&namespace=ns'
const KEY_HEADERS = { 'X-Snowplow-Refresh-Class': 'restactions', 'X-Snowplow-Refresh-Key': 'k1' }

const makeServer = () => {
  const calls: string[] = []
  const deleted: string[] = []
  const state = { headers: KEY_HEADERS as Record<string, string>, left: 2, names: ['a', 'b'], readStatus: 200 }
  const fetchMock = vi.fn((url: string, init?: { method?: string }) => {
    const method = init?.method ?? 'GET'
    const respond = (status: number, body: unknown, headers: Record<string, string> = {}) => Promise.resolve({
      headers: new Headers(headers),
      ok: status >= 200 && status < 300,
      status,
      text: () => Promise.resolve(JSON.stringify(body)),
    } as unknown as Response)
    if (method === 'GET') {
      calls.push('GET')

      return respond(state.readStatus, { left: state.left, names: state.names }, state.headers)
    }
    const name = new URL(url).searchParams.get('name') ?? ''
    calls.push(`${method} ${name}`)
    deleted.push(name)

    return respond(200, { metadata: { name } })
  })
  vi.stubGlobal('fetch', fetchMock)

  return { calls, deleted, fetchMock, state }
}

const settle = async () => {
  for (let i = 0; i < 400; i++) {
    // eslint-disable-next-line no-await-in-loop -- one turn of the promise queue at a time
    await Promise.resolve()
  }
}

// ---- the stand-in for snowplow's /jq ----
const EXPR = {
  comp: '${ .comps }',
  def: '${ .def }',
  entries: '${ entries }',
  expected: '${ .comps }',
  holdsAlways: '${ true }',
  listed: '${ .read.names }',
  message: '${ message }',
  seen: '${ .before.left.names }',
  until: '${ .read.left == 0 }',
} as const
const jq = (expression: string, vals: Record<string, unknown>): Promise<unknown> => {
  const view = vals as { before?: { left?: { names?: string[] } }; json: { comps?: string; def?: string }; read?: { left?: number; names?: string[] } }
  switch (expression) {
    case EXPR.expected: return Promise.resolve(view.json.comps)
    case EXPR.seen: return Promise.resolve(view.before?.left?.names)
    case EXPR.listed: return Promise.resolve(view.read?.names)
    case EXPR.comp: return Promise.resolve(view.json.comps)
    case EXPR.def: return Promise.resolve(view.json.def)
    case EXPR.until: return Promise.resolve(view.read?.left === 0)
    case EXPR.holdsAlways: return Promise.resolve(true)
    case EXPR.message: return Promise.resolve(`${view.read?.left} left`)
    case EXPR.entries: return Promise.resolve([{ name: 'a', since: '2026-12-24T14:05:00Z', state: 'waiting' }])
    default: return Promise.reject(new Error(`unexpected expression ${expression}`))
  }
}

/** The tab's live-refresh stream, stood in for: a test says "the stream signalled" by calling `refetch`. */
const watches: Array<{ refetch: () => unknown; stopped: boolean }> = []
const standInForTheStream = () => {
  watches.length = 0
  vi.spyOn(refreshManager, 'arm').mockImplementation((_id, _coords, _key, refetch) => {
    const entry = { refetch, stopped: false }
    watches.push(entry)

    return () => { entry.stopped = true }
  })
}

const makeCtx = (over: Partial<ActionContext> = {}) => {
  const views: AwaitView[] = []
  const handlers: { onCheckNow?: () => void; onStop?: () => void } = {}
  const closed = vi.fn()
  const ctx: ActionContext = {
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
    resolveJq: vi.fn(jq),
    setLoading: vi.fn(),
    subscribeSse: vi.fn(() => () => undefined),
    supportsCallProvenance: () => Promise.resolve(false),
    waitWindow: (view, wired) => {
      views.push(view)
      Object.assign(handlers, wired)

      return { close: closed, update: (next) => { views.push(next) } }
    },
    ...over,
  }

  return { closed, ctx, handlers, views, watches }
}

const refs = (): ResourcesRefs => ({
  items: [
    { allowed: true, id: 'delete-comp', path: '/call?resource=things&namespace=ns&name=x', payload: {}, verb: 'DELETE' },
    { allowed: true, id: 'delete-def', path: '/call?resource=defs&namespace=ns&name=x', payload: {}, verb: 'DELETE' },
  ],
})

const deleteComp = { fanOutPath: 'comps', payloadToOverride: [{ name: 'metadata.name', value: EXPR.comp }, { name: 'metadata.namespace', value: 'ns' }], resourceRefId: 'delete-comp' }
const deleteDef = { payloadToOverride: [{ name: 'metadata.name', value: EXPR.def }, { name: 'metadata.namespace', value: 'ns' }], resourceRefId: 'delete-def' }
const wait = { path: WAIT_PATH, until: EXPR.until }
const action = (ops: unknown[], over: Partial<RestAction> = {}): RestAction => ({
  headers: [],
  id: 'a1',
  ops: ops as RestAction['ops'],
  payload: { comps: ['a', 'b'], def: 'bp' },
  resourceRefId: 'delete-comp',
  type: 'rest',
  ...over,
})
const run = (act: RestAction, ctx: ActionContext) => dispatchAction(act, { resourcesRefs: refs() }, ctx)

describe('an ops entry with await, inside a set', () => {
  beforeEach(standInForTheStream)
  afterEach(() => {
    vi.unstubAllGlobals()
    vi.restoreAllMocks()
  })

  it('the write after the wait is sent only once `until` holds', async () => {
    const server = makeServer()
    const { ctx, watches } = makeCtx()
    const running = run(action([deleteComp, { await: wait }, deleteDef]), ctx)
    await settle()
    expect(server.deleted).toEqual(['a', 'b'])
    expect(server.calls).toEqual(['DELETE a', 'DELETE b', 'GET'])
    server.state.left = 1
    watches[0].refetch()
    await settle()
    expect(server.deleted).toEqual(['a', 'b'])
    server.state.left = 0
    watches[0].refetch()
    await running
    expect(server.calls).toEqual(['DELETE a', 'DELETE b', 'GET', 'GET', 'GET', 'DELETE bp'])
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
  })

  it('asks once for the whole set, before anything is sent, wait and last write included', async () => {
    const server = makeServer()
    server.state.left = 0
    const { ctx } = makeCtx()
    await run(action([deleteComp, { await: wait }, deleteDef]), ctx)
    expect(ctx.confirm).toHaveBeenCalledTimes(1)
    expect(server.deleted).toEqual(['a', 'b', 'bp'])
  })

  it('tells the window what is going on: its title, the sentence, the list with its words, the stop button', async () => {
    const server = makeServer()
    const { ctx, views, watches } = makeCtx()
    const act = action([deleteComp, { await: { ...wait, doneLabel: 'Deleted', entries: EXPR.entries, keepOpenMessage: 'Keep this page open.', message: EXPR.message, note: 'Removed only when none is left.', progress: '0 of 1 deleted', stopLabel: 'Stop waiting', title: 'Waiting', waitingLabel: 'Being deleted' } }, deleteDef])
    const running = run(act, ctx)
    await settle()
    expect(views[0]).toMatchObject({ entries: [{ label: 'Being deleted', name: 'a', since: '2026-12-24T14:05:00Z', state: 'waiting' }], keepOpen: 'Keep this page open.', message: '2 left', note: 'Removed only when none is left.', phase: 'waiting', progress: '0 of 1 deleted', stopLabel: 'Stop waiting', title: 'Waiting' })
    server.state.left = 0
    watches[0].refetch()
    await running
  })

  it('a stop: the write after the wait is never sent, the window says it ended there and the set says what was already made', async () => {
    const server = makeServer()
    const { ctx, handlers, views } = makeCtx()
    const act = action([deleteComp, { await: { ...wait, stoppedMessage: 'You stopped waiting.', stoppedNote: 'a is still there.', stoppedTitle: 'Stopped' } }, deleteDef])
    const running = run(act, ctx)
    await settle()
    handlers.onStop?.()
    await running
    expect(server.deleted).toEqual(['a', 'b'])
    expect(views.at(-1)).toMatchObject({ message: 'You stopped waiting.', note: 'a is still there.', phase: 'ended', title: 'Stopped', tone: 'warning' })
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })

  it('a read that fails: nothing is sent after the wait, and it is said', async () => {
    const server = makeServer()
    const { ctx, watches } = makeCtx()
    const running = run(action([deleteComp, { await: wait }, deleteDef]), ctx)
    await settle()
    server.state.readStatus = 500
    watches[0].refetch()
    await running
    expect(server.deleted).toEqual(['a', 'b'])
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.await.read-failed') }))
  })

  it('a path that is not /call? is a wrong set-up: nothing after the wait is sent, and it is said', async () => {
    const server = makeServer()
    const { ctx } = makeCtx()
    await run(action([deleteComp, { await: { ...wait, path: '/api/v1/pods' } }, deleteDef]), ctx)
    expect(server.deleted).toEqual(['a', 'b'])
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.await.bad-setup') }))
  })

  it('the write after the wait that is refused: the window says the set was refused there, with that write\'s own words', async () => {
    const server = makeServer()
    const base = server.fetchMock.getMockImplementation()!
    server.fetchMock.mockImplementation((url: string, init?: { method?: string }) => {
      const name = new URL(url).searchParams.get('name') ?? ''
      if (init?.method === 'DELETE' && name === 'bp') {
        return Promise.resolve({ headers: new Headers(), ok: false, status: 409, text: () => Promise.resolve(JSON.stringify({ message: 'still has compositions', reason: 'Conflict' })) } as unknown as Response)
      }

      return base(url, init)
    })
    const { ctx, views } = makeCtx()
    const act = action([deleteComp, { await: { ...wait, entries: EXPR.entries, refusedTitle: 'Refused' } }, { ...deleteDef, errorMessage: 'A new one appeared.' }])
    const running = run(act, ctx)
    await settle()
    server.state.left = 0
    watches[0].refetch()
    await running
    expect(views.at(-1)).toMatchObject({ message: 'A new one appeared.', phase: 'ended', title: 'Refused', tone: 'error' })
  })

  it('the write after the wait asks for a verification and the person does not complete it: the window says what is done and what is to do', async () => {
    const server = makeServer()
    const base = server.fetchMock.getMockImplementation()!
    server.fetchMock.mockImplementation((url: string, init?: { method?: string }) => (init?.method === 'DELETE' && new URL(url).searchParams.get('name') === 'bp'
      ? Promise.resolve({ headers: new Headers(), ok: false, status: 403, text: () => Promise.resolve(JSON.stringify({ message: 'krateo:step-up-required acr=gold capability=defs.delete; Removing a blueprint', reason: 'Forbidden' })) } as unknown as Response)
      : base(url, init)))
    const needed = { acr: 'gold', kind: 'needed' as const }
    const { ctx, views } = makeCtx({
      confirm: vi.fn((...args: unknown[]) => Promise.resolve(!args[4])) as unknown as ActionContext['confirm'],
      stepUp: { decide: (_method, _url, asked) => Promise.resolve(asked ? needed : { kind: 'open' as const }), recheck: (decision) => decision, require: vi.fn(() => Promise.resolve()) },
    })
    const running = run(action([deleteComp, { await: { ...wait, entries: EXPR.entries, refusedTitle: 'Refused' } }, deleteDef]), ctx)
    await settle()
    server.state.left = 0
    watches[0].refetch()
    await running
    expect(server.deleted).toEqual(['a', 'b'])
    expect(ctx.confirm).toHaveBeenCalledTimes(2)
    const last = views.at(-1)
    expect(last).toMatchObject({ phase: 'ended', title: 'Refused', tone: 'error' })
    expect(last?.message).toContain('You didn’t complete the verification. 2 of 3 steps are done and stay. Still to do: remove ')
    // Said in one place: the window of the wait.
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it.each([
    ['neither a write nor a wait', [deleteComp, {}, deleteDef]],
    ['both a write and a wait', [deleteComp, { await: wait, resourceRefId: 'delete-def' }, deleteDef]],
  ])('an entry that is %s sends nothing at all, and it is said before anything is asked', async (_name, ops) => {
    const server = makeServer()
    const { ctx } = makeCtx()
    await run(action(ops), ctx)
    expect(server.calls).toEqual([])
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.ops.entry-wrong') }))
  })

  it('a wait with no write before it (nothing to delete) has nothing to wait for: it is passed over and nothing is read', async () => {
    const server = makeServer()
    const { ctx } = makeCtx()
    await run(action([deleteComp, { await: wait }, deleteDef], { payload: { comps: [], def: 'bp' } }), ctx)
    expect(server.calls).toEqual(['DELETE bp'])
  })

  it('with readFirst on the same action: the reads, the confirmation, the reads again, the writes, the wait, the write after it', async () => {
    const server = makeServer()
    server.state.left = 0
    const order: string[] = []
    const confirm = vi.fn(() => {
      order.push('confirm')

      return Promise.resolve(true)
    })
    const { ctx } = makeCtx({ confirm })
    const base = server.fetchMock.getMockImplementation()!
    server.fetchMock.mockImplementation((url: string, init?: { method?: string }) => {
      order.push(init?.method === 'GET' ? 'GET' : `${init?.method} ${new URL(url).searchParams.get('name')}`)

      return base(url, init)
    })
    const act = action([deleteComp, { await: wait }, deleteDef], { readFirst: { mustHold: [{ that: EXPR.holdsAlways }], reads: [{ name: 'left', path: WAIT_PATH }] } })
    await run(act, ctx)
    expect(order).toEqual(['GET', 'confirm', 'GET', 'DELETE a', 'DELETE b', 'GET', 'DELETE bp'])
  })

  it('a list that never held the compositions (the person cannot see them) does not end the wait: the blueprint is not removed, the window says it cannot follow', async () => {
    const server = makeServer()
    server.state.names = []
    const { ctx, handlers, views, watches } = makeCtx()
    const list = { expected: EXPR.expected, listed: EXPR.listed, path: WAIT_PATH, seen: EXPR.seen }
    const act = action([deleteComp, { await: list }, deleteDef], { readFirst: { mustHold: [{ that: EXPR.holdsAlways }], reads: [{ name: 'left', path: WAIT_PATH }] } })
    const running = run(act, ctx)
    await settle()
    expect(server.deleted).toEqual(['a', 'b'])
    expect(views.at(-1)?.cannotFollow).toBeTruthy()
    expect(watches).toHaveLength(1)
    handlers.onStop?.()
    await running
    expect(server.deleted).toEqual(['a', 'b'])
  })

  it('an entry that was not in the confirmed list ends the wait as a refusal in the window: the blueprint is not removed', async () => {
    const server = makeServer()
    const { ctx, views, watches } = makeCtx()
    const list = { expected: EXPR.expected, listed: EXPR.listed, path: WAIT_PATH, refusedTitle: 'Refused', seen: EXPR.seen }
    const act = action([deleteComp, { await: list }, deleteDef], { readFirst: { mustHold: [{ that: EXPR.holdsAlways }], reads: [{ name: 'left', path: WAIT_PATH }] } })
    const running = run(act, ctx)
    await settle()
    server.state.names = ['b', 'z']
    watches[0].refetch()
    await running
    expect(server.deleted).toEqual(['a', 'b'])
    expect(views.at(-1)).toMatchObject({ message: t('app.common.actions.await.new-entry'), phase: 'ended', title: 'Refused', tone: 'error' })
  })

  it('a list that held them is over once it omits them: the blueprint is then removed', async () => {
    const server = makeServer()
    const { ctx, watches } = makeCtx()
    const list = { expected: EXPR.expected, listed: EXPR.listed, path: WAIT_PATH, seen: EXPR.seen }
    const act = action([deleteComp, { await: list }, deleteDef], { readFirst: { mustHold: [{ that: EXPR.holdsAlways }], reads: [{ name: 'left', path: WAIT_PATH }] } })
    const running = run(act, ctx)
    await settle()
    expect(server.deleted).toEqual(['a', 'b'])
    server.state.names = ['b']
    watches[0].refetch()
    await settle()
    expect(server.deleted).toEqual(['a', 'b'])
    server.state.names = []
    watches[0].refetch()
    await running
    expect(server.deleted).toEqual(['a', 'b', 'bp'])
  })
})
