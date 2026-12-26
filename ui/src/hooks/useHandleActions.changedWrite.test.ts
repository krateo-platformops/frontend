/* eslint-disable no-template-curly-in-string -- the overrides are jq expressions in ${ … } */
/**
 * A Form that edits an object saves only what the person changed: a PATCH whose body is the whole form is sent as a JSON patch
 * that tests each changed field first (actionChangedWrite.ts, changedWrite.ts).
 */
import { afterEach, describe, expect, it, vi } from 'vitest'

import { restAction } from './__fixtures__/restAction'
import type { ChangedRuntime } from './actionChangedWrite'
import type { ActionFailure } from './actionFailure'
import { type ActionContext, dispatchAction } from './useHandleActions'

const makeCtx = (): ActionContext => ({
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
  resolveJq: vi.fn((expression: string, values: Record<string, unknown>) => Promise.resolve(expression === '${ .json }' ? values.json : `jq:${expression}`)),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
})

const REF = {
  allowed: true,
  id: 'ref',
  path: '/call?apiVersion=composition.krateo.io%2Fv0-1-0&resource=pwapps&name=pw-a&namespace=pw-test',
  payload: { apiVersion: 'composition.krateo.io/v0-1-0', kind: 'Pwapp', metadata: { name: 'pw-a', namespace: 'pw-test', resourceVersion: '7' } },
  verb: 'PATCH' as const,
}
const WHOLE = [{ name: 'spec', value: '${ .json }' }]
const OPENED = { hosts: ['a.x'], replicas: 3, title: 'Alpha' }

type Answer = { body: unknown; status: number }
/** PATCH answers `patch`; GET answers `current`. Every request is kept. */
const serve = (patch: Answer, current?: Answer) => {
  const calls: Array<{ body: string | undefined; headers: Record<string, string>; method: string; url: string }> = []
  vi.stubGlobal('fetch', vi.fn((url: string, init: { body?: string; headers: Record<string, string>; method: string }) => {
    calls.push({ body: init.body, headers: init.headers, method: init.method, url })
    const answer = init.method === 'GET' ? (current ?? { body: {}, status: 200 }) : patch
    return Promise.resolve({ headers: new Headers(), ok: answer.status < 400, status: answer.status, text: () => Promise.resolve(JSON.stringify(answer.body)) } as unknown as Response)
  }))
  return calls
}

const changedRuntime = (opened: Record<string, unknown> = OPENED, removable?: ChangedRuntime['removable'], isDefault?: ChangedRuntime['isDefault']) => ({
  labelOf: vi.fn((path: readonly string[]) => path.join('.')),
  opened,
  rebase: vi.fn(),
  ...(removable ? { removable } : {}),
  ...(isDefault ? { isDefault } : {}),
}) satisfies ChangedRuntime

const send = async (values: Record<string, unknown>, over: { action?: Parameters<typeof restAction>[0]; changed?: ChangedRuntime | undefined; secretPaths?: string[][]; verb?: 'PATCH' | 'POST' } = {}) => {
  const ctx = makeCtx()
  const onFailed = vi.fn((_failure: ActionFailure) => true)
  const changed = 'changed' in over ? over.changed : changedRuntime()
  await dispatchAction(
    restAction({ payloadToOverride: WHOLE, ...over.action }),
    { changed, customPayload: values, onFailed, resourcesRefs: { items: [{ ...REF, verb: over.verb ?? 'PATCH' }] }, secretPaths: over.secretPaths },
    ctx,
  )
  return { ctx, onFailed }
}

afterEach(() => { vi.unstubAllGlobals() })

describe('a form that edits an object sends only what the person changed', () => {
  it('sends a JSON patch: a test of what the form opened with, then the new value, of the changed field only', async () => {
    const calls = serve({ body: { kind: 'Pwapp' }, status: 200 })
    await send({ hosts: ['a.x'], replicas: 5, title: 'Alpha' })
    const patches = calls.filter((call) => call.method === 'PATCH')
    expect(patches).toHaveLength(1)
    expect(patches[0].headers['Content-Type']).toBe('application/json-patch+json')
    expect(JSON.parse(patches[0].body!)).toEqual([
      { op: 'test', path: '/spec/replicas', value: 3 },
      { op: 'add', path: '/spec/replicas', value: 5 },
    ])
  })

  it('the confirmation shows the changed field only, not the whole form', async () => {
    serve({ body: {}, status: 200 })
    const { ctx } = await send({ hosts: ['a.x'], replicas: 5, title: 'Alpha' })
    const radius = (ctx.confirm as ReturnType<typeof vi.fn>).mock.calls[0][0] as { diff: { patch?: unknown; after?: unknown } }
    const shown = JSON.stringify(radius)
    expect(shown).toContain('replicas')
    expect(shown).not.toContain('Alpha')
    expect(shown).not.toContain('a.x')
  })

  it('the type the action declared (a merge patch) does not stay on a JSON patch, and is not sent twice', async () => {
    const calls = serve({ body: {}, status: 200 })
    await send({ ...OPENED, replicas: 4 }, { action: { headers: ['Content-Type: application/merge-patch+json'] } })
    const [{ headers }] = calls
    expect(Object.keys(headers).filter((name) => name.toLowerCase() === 'content-type')).toEqual(['Content-Type'])
    expect(headers['Content-Type']).toBe('application/json-patch+json')
  })

  it('nothing changed: no request, no confirmation, and the form is told', async () => {
    const calls = serve({ body: {}, status: 200 })
    const { ctx, onFailed } = await send({ ...OPENED })
    expect(calls).toEqual([])
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'nothing' }))
  })

  it('a field typed and typed back is no change either', async () => {
    const calls = serve({ body: {}, status: 200 })
    await send({ hosts: ['a.x'], replicas: '3', title: 'Alpha' })
    expect(calls).toEqual([])
  })

  it('a secret that was typed is sent as an add with no test, and is not shown in the confirmation', async () => {
    const calls = serve({ body: {}, status: 200 })
    const { ctx } = await send({ ...OPENED, apiToken: 'TYPED-secret-9' }, { secretPaths: [['apiToken']] })
    expect(JSON.parse(calls[0].body!)).toEqual([{ op: 'add', path: '/spec/apiToken', value: 'TYPED-secret-9' }])
    expect(JSON.stringify((ctx.confirm as ReturnType<typeof vi.fn>).mock.calls[0][0])).not.toContain('TYPED-secret-9')
  })
})

describe('refused because somebody else changed what the person changed', () => {
  const refused: Answer = { body: { code: 422, kind: 'Status', message: 'the server rejected our request due to an error in our request', reason: 'Invalid', status: 'Failure' }, status: 422 }

  it('names the field and what it is now, and starts the form again from the object as it is', async () => {
    const calls = serve(refused, { body: { spec: { hosts: ['a.x'], replicas: 9, title: 'Alpha' } }, status: 200 })
    const changed = changedRuntime()
    const { ctx, onFailed } = await send({ hosts: ['a.x'], replicas: 5, title: 'Alpha' }, { changed })
    expect(calls.map((call) => call.method)).toEqual(['PATCH', 'GET'])
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ fields: [{ field: 'replicas', value: '9' }], kind: 'changed-elsewhere', more: 0 }))
    expect(changed.rebase).toHaveBeenCalledWith({ spec: { hosts: ['a.x'], replicas: 9, title: 'Alpha' } }, ['spec'])
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  const LABELLED = { hosts: ['a.x'], labels: { env: 'prod', tier: 'gold' }, replicas: 3 }
  const SHOWN = (path: readonly string[]) => path[0] === 'labels'

  it('a label the person removed is removed: a test of what it was, then the remove', async () => {
    const calls = serve({ body: {}, status: 200 })
    await send({ hosts: ['a.x'], labels: { env: 'prod' }, replicas: 3 }, { changed: changedRuntime(LABELLED, SHOWN) })
    expect(JSON.parse(calls.filter((call) => call.method === 'PATCH')[0].body!)).toEqual([
      { op: 'test', path: '/spec/labels/tier', value: 'gold' },
      { op: 'remove', path: '/spec/labels/tier' },
    ])
  })

  it('the confirmation shows a removed entry as the word, never as null or as a value', async () => {
    serve({ body: {}, status: 200 })
    const { ctx } = await send({ hosts: ['a.x'], labels: { env: 'prod' }, replicas: 3 }, { changed: changedRuntime(LABELLED, SHOWN) })
    const shown = JSON.stringify((ctx.confirm as ReturnType<typeof vi.fn>).mock.calls[0][0])
    expect(shown).toContain('(removed)')
    expect(shown).not.toContain('null')
  })

  it('the last label removed (the whole map gone) removes the map, tested whole', async () => {
    const calls = serve({ body: {}, status: 200 })
    await send({ hosts: ['a.x'], replicas: 3 }, { changed: changedRuntime(LABELLED, SHOWN) })
    expect(JSON.parse(calls.filter((call) => call.method === 'PATCH')[0].body!)).toEqual([
      { op: 'test', path: '/spec/labels', value: { env: 'prod', tier: 'gold' } },
      { op: 'remove', path: '/spec/labels' },
    ])
  })

  it('an optional group the person emptied (every field cleared) is removed whole, tested whole', async () => {
    const calls = serve({ body: {}, status: 200 })
    const shown = (path: readonly string[]) => path[0] === 'limits'
    await send({ hosts: ['a.x'], limits: { cpu: undefined, memory: undefined }, replicas: 3, title: 'Alpha' }, { changed: changedRuntime({ ...OPENED, limits: { cpu: '1', memory: '2Gi' } }, shown) })
    expect(JSON.parse(calls.filter((call) => call.method === 'PATCH')[0].body!)).toEqual([
      { op: 'test', path: '/spec/limits', value: { cpu: '1', memory: '2Gi' } },
      { op: 'remove', path: '/spec/limits' },
    ])
  })

  it('a label removed while somebody else changed it: nothing is written, the conflict is named', async () => {
    const calls = serve(refused, { body: { spec: { hosts: ['a.x'], labels: { env: 'prod', tier: 'silver' }, replicas: 3 } }, status: 200 })
    const { onFailed } = await send({ hosts: ['a.x'], labels: { env: 'prod' }, replicas: 3 }, { changed: changedRuntime(LABELLED, SHOWN) })
    expect(calls.map((call) => call.method)).toEqual(['PATCH', 'GET'])
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ fields: [{ field: 'labels.tier', value: 'silver' }], kind: 'changed-elsewhere' }))
  })

  it('a field the form does not show is never touched, whatever the form holds for it', async () => {
    const calls = serve({ body: {}, status: 200 })
    await send({ hosts: ['a.x'], labels: { env: 'prod', tier: 'gold' }, replicas: 3 }, { changed: changedRuntime({ ...LABELLED, injected: { x: 1 } }, SHOWN) })
    expect(calls).toHaveLength(0)
  })

  it('a default the form filled in and the person never touched is not their change, in the patch or in the confirmation', async () => {
    const calls = serve({ body: {}, status: 200 })
    const { ctx } = await send({ hosts: ['a.x'], replicas: 3, retries: 1, title: 'Bravo' }, { changed: changedRuntime(OPENED, undefined, (path, value) => path[0] === 'retries' && value === 1) })
    expect(JSON.parse(calls.filter((call) => call.method === 'PATCH')[0].body!)).toEqual([
      { op: 'test', path: '/spec/title', value: 'Alpha' },
      { op: 'add', path: '/spec/title', value: 'Bravo' },
    ])
    expect(JSON.stringify((ctx.confirm as ReturnType<typeof vi.fn>).mock.calls)).not.toContain('retries')
  })

  it('a form where only defaults differ has nothing to save', async () => {
    const calls = serve({ body: {}, status: 200 })
    const { onFailed } = await send({ ...OPENED, retries: 1 }, { changed: changedRuntime(OPENED, undefined, (path) => path[0] === 'retries') })
    expect(calls).toHaveLength(0)
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'nothing' }))
  })

  it('a field the person did not change is never the cause, whoever changed it', async () => {
    serve(refused, { body: { spec: { hosts: ['a.x'], replicas: 3, title: 'Changed by somebody else' } }, status: 200 })
    const { onFailed } = await send({ hosts: ['a.x'], replicas: 5, title: 'Alpha' })
    // replicas is what the form opened with: the refusal is not a conflict, so the form gets the plain refusal
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'http', status: 422 }))
  })

  it('a list or a long text is named without its value', async () => {
    serve(refused, { body: { spec: { hosts: ['b.x'], replicas: 3, title: 'Alpha' } }, status: 200 })
    const { onFailed } = await send({ hosts: ['c.x'], replicas: 3, title: 'Alpha' })
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ fields: [{ field: 'hosts', value: undefined }], kind: 'changed-elsewhere', more: 0 }))
  })

  it('several fields: at most three are named, the rest counted', async () => {
    serve(refused, { body: { spec: { p: 'z', q: 'z', r: 'z', s: 'z', t: 'z' } }, status: 200 })
    const { onFailed } = await send({ p: '1', q: '1', r: '1', s: '1', t: '1' }, { changed: changedRuntime({ p: '0', q: '0', r: '0', s: '0', t: '0' }) })
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ fields: ['p', 'q', 'r'].map((field) => ({ field, value: undefined })), kind: 'changed-elsewhere', more: 2 }))
  })

  it('a target that refuses the patch type (415) shows that error; the whole-object way does not come back', async () => {
    const calls = serve({ body: { code: 415, kind: 'Status', message: 'the body was not accepted', reason: 'UnsupportedMediaType', status: 'Failure' }, status: 415 })
    const { onFailed } = await send({ ...OPENED, replicas: 4 })
    expect(calls.map((call) => call.method)).toEqual(['PATCH'])
    expect(onFailed).toHaveBeenCalledWith(expect.objectContaining({ kind: 'http', status: 415 }))
  })
})

describe('everything that is not such a save is sent as it always was', () => {
  it.each([
    ['a create (POST)', { verb: 'POST' as const }],
    ['a form that gave no opened values', { changed: undefined }],
    ['a per-field override', { action: { payloadToOverride: [{ name: 'spec.replicas', value: '${ .json.replicas }' }] } }],
    ['a whole-form body plus a literal elsewhere in the object', { action: { payloadToOverride: [...WHOLE, { name: 'spec.kind', value: 'x' }] } }],
  ])('%s', async (_label, over) => {
    const calls = serve({ body: {}, status: 200 })
    await send({ ...OPENED, replicas: 4 }, over)
    expect(calls).toHaveLength(1)
    expect(calls[0].headers['Content-Type']).not.toBe('application/json-patch+json')
    expect(Array.isArray(JSON.parse(calls[0].body!))).toBe(false)
  })
})
