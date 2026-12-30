// @vitest-environment jsdom
/**
 * `readFirst` with `ops` whose entries join by what was read (`when`): the second look decides them again, before the first write and
 * after the pause of a verification, for the writes still to be sent.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq-override DSL). */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { t } from '../i18n'
import type { WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }
type Thing = { uid: string }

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

const respond = (status: number, body: unknown) => Promise.resolve({ ok: status < 300, status, text: () => Promise.resolve(JSON.stringify(body)) } as unknown as Response)

describe('readFirst: the `when` of an `ops` entry is decided again', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const MADE = '${ .read.thing.metadata.uid != "none" }'
  const NOT_MADE = '${ .read.thing.metadata.uid == "none" }'
  const entry = (name: string, when?: string) => ({ payloadToOverride: [{ name: 'metadata.name', value: name }, { name: 'metadata.namespace', value: 'ns' }], resourceRefId: 'create', ...(when ? { when } : {}) })
  /** `asksAt`: the write of this name is refused until it carries the verification. `onWrite` / `whileAsked`: what happens to the platform meanwhile. */
  const run = async (ops: ReturnType<typeof entry>[], { asksAt, onWrite, uid, whileAsked }: { asksAt?: string; onWrite?: (thing: Thing) => void; uid: string; whileAsked?: (thing: Thing) => void }) => {
    const thing: Thing = { uid }
    const written: string[] = []
    vi.stubGlobal('fetch', vi.fn((_url: string, init?: { body?: string; headers?: Record<string, string>; method?: string }) => {
      if (init?.method === 'GET') { return respond(200, { metadata: { name: 'x', uid: thing.uid } }) }
      const { name } = (JSON.parse(init?.body ?? '{}') as { metadata: { name: string } }).metadata
      if (name === asksAt && init?.headers?.Authorization !== 'Bearer verified') {
        return respond(403, { message: 'krateo:step-up-required acr=gold capability=things.create; Creating a thing', reason: 'Forbidden' })
      }
      onWrite?.(thing)
      written.push(name)
      return respond(201, { metadata: { name } })
    }))
    let held = false
    const credential = { acr: 'gold', expiresAt: Date.now() + 60_000, token: 'verified', username: 'ada' }
    const decided = () => (held ? { acr: 'gold', credential, kind: 'held' as const } : { acr: 'gold', kind: 'needed' as const })
    const confirm = vi.fn((...args: unknown[]) => {
      if (args[4]) { held = true }
      if (args[4] || !asksAt) { whileAsked?.(thing) }
      return Promise.resolve(true)
    })
    const resolveJq = vi.fn((expression: string, vals: Record<string, unknown>) => {
      const made = (vals as { read?: { thing?: { metadata: Thing } } }).read?.thing?.metadata.uid !== 'none'
      if (expression === MADE) { return Promise.resolve(made) }
      return Promise.resolve(expression === NOT_MADE ? !made : true)
    })
    const ctx = makeCtx({
      confirm: confirm as unknown as ActionContext['confirm'],
      resolveJq,
      stepUp: { decide: (_method: string, _url: string, asked?: string) => Promise.resolve(asked ? decided() : { kind: 'open' as const }), recheck: decided, require: vi.fn(() => Promise.resolve()) },
    })
    const action: RestAction = { headers: [], id: 'a4', ops, readFirst: { mustHold: [{ that: '${ true }' }], reads: [{ name: 'thing', path: '/call?resource=things&name=x' }] }, resourceRefId: 'create', type: 'rest' }
    await dispatchAction(action, { customPayload: { thing: 'x' }, resourcesRefs: { items: [{ allowed: true, id: 'create', path: '/call?resource=things&apiVersion=example.com%2Fv1&namespace=ns&name=placeholder', payload: {}, verb: 'POST' }] } }, ctx)

    return { ctx, written }
  }
  const made = (thing: Thing) => { thing.uid = 'made' }

  it('CONTROL: nothing changed meanwhile, and the entries that join are written', async () => {
    const { written } = await run([entry('first'), entry('second', NOT_MADE), entry('third', MADE)], { uid: 'none' })

    expect(written).toEqual(['first', 'second'])
  })

  it.each([
    ['an entry of the set no longer joins', [entry('first'), entry('second', NOT_MADE)]],
    ['an entry that was left out joins now', [entry('first'), entry('second', MADE)]],
  ])('%s when the person has confirmed: nothing is sent, and they are told', async (_what, ops) => {
    const { ctx, written } = await run(ops, { uid: 'none', whileAsked: made })

    expect(written).toEqual([])
    expect(ctx.notification.error).toHaveBeenCalledWith(expect.objectContaining({ description: t('app.common.actions.read-first.changed') }))
  })

  it('an entry still to be sent no longer joins after the pause for a verification: the rest is not sent', async () => {
    const { ctx, written } = await run([entry('first'), entry('second'), entry('third', NOT_MADE)], { asksAt: 'second', uid: 'none', whileAsked: made })

    expect(written).toEqual(['first'])
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls.map(([shown]) => (shown as { description: string }).description.split('.')[0])).toEqual([t('app.common.actions.set.stopped-changed', { applied: 1, missing: '', total: 3 }).split('.')[0]])
  })

  it('create it or change it, as a pair: the set\'s own create does not stop the rest', async () => {
    const { ctx, written } = await run([entry('create', NOT_MADE), entry('change', MADE), entry('last')], { asksAt: 'last', onWrite: made, uid: 'none' })

    expect(written).toEqual(['create', 'last'])
    expect(ctx.notification.success).toHaveBeenCalledTimes(1)
  })
})
