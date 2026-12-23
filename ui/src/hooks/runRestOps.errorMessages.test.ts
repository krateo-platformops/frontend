/**
 * An op of an `ops` set carries its own words for its failure (`errorMessage`, `errorMessageCases`, `onErrorSetExtras`),
 * as a single write does. Exercised through dispatchAction with a fully-mocked ActionContext:
 *   - the FIRST failing op's words are the toast's sentence, and the ops after it are never sent;
 *   - cases choose by the refusal (status, `when` over `.response`), as for a single write;
 *   - an op with no words of its own, or a failure that never got an answer, keeps the set's own sentence;
 *   - the title still says whether anything was applied before the failing op;
 *   - `onErrorSetExtras` is handed to the page for the failing op only.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq DSL). */
import { afterEach, describe, expect, it, vi } from 'vitest'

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
  notification: { error: vi.fn(), success: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  // Just the expressions these tests use: a payload name, and what reads the refusal.
  resolveJq: vi.fn((expr: string, vals: Record<string, unknown>): Promise<unknown> => {
    const response = (vals.response ?? {}) as { reason?: string }
    if (expr === '${ .response.reason == "AlreadyExists" }') { return Promise.resolve(response.reason === 'AlreadyExists') }
    if (expr === '${ .response.reason }') { return Promise.resolve(response.reason) }
    return Promise.resolve('x')
  }),
  setActionExtras: vi.fn(),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

const answer = (status: number, body: Record<string, unknown>): Response =>
  ({ ok: status < 400, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)

const ref = (id: string, resource: string) => ({ allowed: true, id, path: `/call?apiVersion=v1&resource=${resource}`, payload: {}, verb: 'POST' as const })
const refs = (): ResourcesRefs => ({ items: [ref('store', 'secrets'), ref('create', 'users')] })

const action = (second: Record<string, unknown> = {}, first: Record<string, unknown> = {}): RestAction => ({
  headers: [],
  id: 'a1',
  ops: [{ payload: { kind: 'Secret' }, resourceRefId: 'store', ...first }, { payload: { kind: 'User' }, resourceRefId: 'create', ...second }],
  resourceRefId: 'store',
  type: 'rest',
} as unknown as RestAction)

const run = (act: RestAction, ctx: ActionContext) => dispatchAction(act, { customPayload: { username: 'ana' }, resourcesRefs: refs() }, ctx)
const errorToast = (ctx: ActionContext) => (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string; message: string }

describe('an op of an ops set says its own failure', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('the failing op\'s errorMessage is the sentence, and the title says one write was applied', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer(201, {})).mockResolvedValueOnce(answer(500, { message: 'internal' }))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()

    await run(action({ errorMessage: 'The password was stored, but the account was not created.' }), ctx)

    expect(errorToast(ctx).description).toBe('The password was stored, but the account was not created.')
    expect(errorToast(ctx).message).toBe('The change was only partly made')
  })

  it('the first op failing says its own words, and the second is never sent', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer(403, { message: 'forbidden' }))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx()

    await run(action({ errorMessage: 'second op words' }, { errorMessage: 'You are not allowed to do this.' }), ctx)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(errorToast(ctx).description).toBe('You are not allowed to do this.')
    expect(errorToast(ctx).message).toBe('The change was not made')
  })

  it('cases choose by the refusal: a 409 and a 403 say different things, one op each', async () => {
    const cases = [
      { fallback: 'That user already exists.', key: 'app.test.exists', status: '409' },
      { fallback: 'You are not allowed to create users.', key: 'app.test.denied', status: '403' },
    ]
    const sayFor = async (status: number): Promise<string> => {
      vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(201, {})).mockResolvedValueOnce(answer(status, { message: 'raw server words' })))
      const ctx = makeCtx()
      await run(action({ errorMessageCases: cases }), ctx)
      return errorToast(ctx).description
    }

    expect(await sayFor(409)).toBe('That user already exists.')
    expect(await sayFor(403)).toBe('You are not allowed to create users.')
  })

  it('a case can read the refusal (`when` over .response), and no case matching falls back to the op\'s errorMessage', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(201, {})).mockResolvedValueOnce(answer(409, { message: 'raw', reason: 'AlreadyExists' })))
    const ctx = makeCtx()
    await run(action({ errorMessage: 'The account was not created.', errorMessageCases: [{ fallback: 'It exists.', key: 'app.test.exists', when: '${ .response.reason == "AlreadyExists" }' }] }), ctx)
    expect(errorToast(ctx).description).toBe('It exists.')

    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(201, {})).mockResolvedValueOnce(answer(500, { message: 'raw' })))
    const other = makeCtx()
    await run(action({ errorMessage: 'The account was not created.', errorMessageCases: [{ fallback: 'It exists.', key: 'app.test.exists', status: '409' }] }), other)
    expect(errorToast(other).description).toBe('The account was not created.')
  })

  it('CONTROL: an op with no words of its own keeps the set\'s sentence, which counts what was applied', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(201, {})).mockResolvedValueOnce(answer(500, { message: 'internal' })))
    const ctx = makeCtx()

    await run(action(), ctx)

    expect(errorToast(ctx).description).toContain('internal')
    expect(errorToast(ctx).description).toContain('The step before it was already done and stays')
  })

  it('words on an op that did NOT fail are not used', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(201, {})).mockResolvedValueOnce(answer(500, { message: 'internal' })))
    const ctx = makeCtx()

    await run(action({}, { errorMessage: 'the first op words' }), ctx)

    expect(errorToast(ctx).description).not.toContain('the first op words')
  })

  it('a failure that never got an answer keeps the set\'s sentence, and sets no extras', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(201, {})).mockRejectedValueOnce(new Error('network down')))
    const ctx = makeCtx()

    await run(action({ errorMessage: 'The account was not created.', onErrorSetExtras: { why: '${ .response.reason }' } }), ctx)

    expect(errorToast(ctx).description).toContain('network down')
    expect(ctx.setActionExtras).not.toHaveBeenCalled()
  })

  it('onErrorSetExtras of the failing op is handed to the page, read from the refusal', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(201, {})).mockResolvedValueOnce(answer(409, { reason: 'AlreadyExists' })))
    const ctx = makeCtx()

    await run(action({ onErrorSetExtras: { fixed: 'plain', why: '${ .response.reason }' } }), ctx)

    expect(ctx.setActionExtras).toHaveBeenCalledWith({ fixed: 'plain', why: 'AlreadyExists' })
  })
})

describe('a refused write from a form in a drawer (the record guard, or a 409: somebody was faster)', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  const single = (): RestAction => ({
    errorMessage: 'Version 1.1.0 was already decided.',
    headers: [],
    id: 'reject',
    onErrorSetExtras: { lostRace: 'reject' },
    payload: { data: {} },
    resourceRefId: 'store',
    type: 'rest',
  } as unknown as RestAction)

  it('leaves the drawer open, shows the sentence and hands the page the lost race (the page extra every widget reads again from); nothing is sent twice', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(answer(409, { message: 'conflict', reason: 'Conflict' }))
    vi.stubGlobal('fetch', fetchMock)
    const onSucceeded = vi.fn()
    const ctx = makeCtx({ resolveJq: vi.fn(() => Promise.resolve('reject')) })

    await dispatchAction(single(), { customPayload: { reason: 'The ingress is open to the whole internet.' }, onSucceeded, resourcesRefs: refs() }, ctx)

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(ctx.closeDrawer).not.toHaveBeenCalled()
    expect(onSucceeded).not.toHaveBeenCalled()
    // A single write draws its sentence in a RefusalDescription (the status line is its detail).
    expect((errorToast(ctx).description as unknown as { props: { sentence: string } }).props.sentence).toBe('Version 1.1.0 was already decided.')
    expect(ctx.setActionExtras).toHaveBeenCalledWith(expect.objectContaining({ lostRace: 'reject' }))
  })

  it('on success the drawer does close (the contrast)', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(answer(200, {})))
    const ctx = makeCtx()

    await dispatchAction(single(), { customPayload: { reason: 'The ingress is open to the whole internet.' }, resourcesRefs: refs() }, ctx)

    expect(ctx.closeDrawer).toHaveBeenCalledOnce()
    expect(ctx.setActionExtras).not.toHaveBeenCalled()
  })
})
