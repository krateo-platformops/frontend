/**
 * runRestOps — the W3-2 multi-op rest action (`ops[]`): ONE submit applies N writes of
 * DIFFERENT shapes as ONE gated set. Exercised through dispatchAction (the real branch
 * point in runRest) with a fully-mocked ActionContext, mirroring the W3-1 fanOutPath
 * coverage in useHandleActions.test.ts — in its own file only for the max-lines budget
 * (the runRestSet.test.ts precedent). Proves the contract:
 *   - each op resolves its OWN resource ref (path/verb) and builds its OWN
 *     payload/payloadToOverride against the SAME submitted values (Role + RoleBinding);
 *   - ONE aggregated confirm; DECLINE = nothing dispatched;
 *   - ordered dispatch, stop-on-first-error (a later op never fires, no navigate);
 *   - config errors (unknown/non-mutating op ref, ops×fanOutPath) dispatch NOTHING.
 */
/* eslint-disable no-template-curly-in-string -- these tests intentionally use literal ${...} (the jq-override / redirect DSL). */
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }

// A fully-mocked ActionContext so the dispatcher runs without React (same shape as
// useHandleActions.test.ts).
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
  resolveJq: vi.fn((expr: string) => Promise.resolve(`jq:${expr}`)),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  // An older snowplow (no `call.provenance`): the AuditRecord path these tests pin.
  supportsCallProvenance: () => Promise.resolve(false),
  ...over,
})

const refs = (items: ResourcesRefs['items']): ResourcesRefs => ({ items })
const fakeResponse = (ok: boolean, body: string): Response =>
  ({ ok, text: () => Promise.resolve(body) } as unknown as Response)

// Two refs with DIFFERENT targets (different plurals) — the shape fanOutPath structurally
// cannot express (it reuses ONE ref's path/verb for every op).
const roleRef = { allowed: true, id: 'create-role', path: '/call?apiVersion=rbac.authorization.k8s.io%2Fv1&resource=roles', payload: {}, verb: 'POST' as const }
const bindingRef = { allowed: true, id: 'create-rolebinding', path: '/call?apiVersion=rbac.authorization.k8s.io%2Fv1&resource=rolebindings', payload: {}, verb: 'POST' as const }
const rbacRefs = () => refs([roleRef, bindingRef])

// A grant-shaped action (Role + RoleBinding): each op carries its OWN static payload
// shape + overrides; both interpolate against the SAME submitted values. The top-level
// resourceRefId is ignored for dispatch (it points at the first op's ref per contract).
const opsAction = (over: Partial<RestAction> = {}): RestAction => ({
  headers: [],
  id: 'a1',
  onSuccessNavigateTo: '/settings/access/${subject}',
  ops: [
    {
      payload: { apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'Role', rules: [{ apiGroups: [''], resources: ['pods'], verbs: ['get'] }] },
      payloadToOverride: [
        { name: 'metadata.name', value: '${ "krateo-access-" + .json.subject }' },
        { name: 'metadata.namespace', value: '${ .json.namespace }' },
      ],
      resourceRefId: 'create-role',
    },
    {
      payload: { apiVersion: 'rbac.authorization.k8s.io/v1', kind: 'RoleBinding', roleRef: { apiGroup: 'rbac.authorization.k8s.io', kind: 'Role' } },
      payloadToOverride: [
        { name: 'metadata.name', value: '${ "krateo-access-" + .json.subject }' },
        { name: 'metadata.namespace', value: '${ .json.namespace }' },
        { name: 'roleRef.name', value: '${ "krateo-access-" + .json.subject }' },
      ],
      resourceRefId: 'create-rolebinding',
    },
  ],
  resourceRefId: 'create-role',
  type: 'rest',
  ...over,
})

// resolveJq stub implementing just the two expressions the action uses.
const opsResolveJq = () => vi.fn((expr: string, vals: Record<string, unknown>): Promise<string> => {
  const json = vals.json as { namespace: string; subject: string }
  if (expr.includes('.json.namespace')) { return Promise.resolve(json.namespace) }
  return Promise.resolve(`krateo-access-${json.subject}`)
})

describe('dispatchAction — W3-2 ops (one submit → N DISTINCT writes via the set fabric)', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('applies two DIFFERENT payload shapes to two DIFFERENT refs behind ONE confirm, in order', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx({ confirm, resolveJq: opsResolveJq() })

    await dispatchAction(
      opsAction(),
      { customPayload: { namespace: 'team-a', subject: 'alice' }, resourcesRefs: rbacRefs() },
      ctx
    )

    // ONE aggregated confirm for the whole set, then one POST per op in authored order,
    // each hitting its OWN ref path with its OWN payload's name/namespace.
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    const urls = fetchMock.mock.calls.map((call) => (call as unknown as [string])[0])
    expect(urls[0]).toBe('http://sp/call?apiVersion=rbac.authorization.k8s.io%2Fv1&resource=roles&name=krateo-access-alice&namespace=team-a')
    expect(urls[1]).toBe('http://sp/call?apiVersion=rbac.authorization.k8s.io%2Fv1&resource=rolebindings&name=krateo-access-alice&namespace=team-a')
    const bodies = fetchMock.mock.calls.map((call) => JSON.parse(((call as unknown as [string, { body: string }])[1]).body) as { kind: string; metadata: { name: string; namespace: string }; roleRef?: { name: string }; rules?: unknown[] })
    expect(bodies[0].kind).toBe('Role')
    expect(bodies[0].rules).toHaveLength(1)
    expect(bodies[0].metadata).toEqual({ name: 'krateo-access-alice', namespace: 'team-a' })
    expect(bodies[1].kind).toBe('RoleBinding')
    expect(bodies[1].roleRef?.name).toBe('krateo-access-alice')
    expect(bodies[1].metadata).toEqual({ name: 'krateo-access-alice', namespace: 'team-a' })
    // Full success → set success toast, drawer closed, onSuccessNavigateTo interpolated
    // from the submitted values.
    expect(ctx.notification.success).toHaveBeenCalled()
    expect(ctx.closeDrawer).toHaveBeenCalled()
    expect(ctx.navigate).toHaveBeenCalledWith('/settings/access/alice')
  })

  it('an op with `when` joins the set only where its expression is true: one submit chooses between two sets of writes', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const jq = opsResolveJq()
    const resolveJq = vi.fn((expr: string, vals: Record<string, unknown>): Promise<unknown> => {
      const json = vals.json as { scope?: string }
      if (expr.includes('scope == "namespace"')) { return Promise.resolve(json.scope === 'namespace') }
      if (expr.includes('scope == "some"')) { return Promise.resolve(json.scope === 'some') }
      return jq(expr, vals)
    })
    const base = opsAction()
    const action = opsAction({ ops: [{ ...base.ops![0], when: '${ .json.scope == "namespace" }' }, { ...base.ops![1], when: '${ .json.scope == "some" }' }] })

    await dispatchAction(action, { customPayload: { namespace: 'team-a', scope: 'some', subject: 'alice' }, resourcesRefs: rbacRefs() }, makeCtx({ resolveJq }))

    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(String((fetchMock.mock.calls[0] as unknown as [string])[0])).toContain('resource=rolebindings')
  })

  it('every `when` false: nothing is sent and the person is told', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: vi.fn(() => Promise.resolve(false)) })
    const base = opsAction()
    const action = opsAction({ ops: base.ops!.map((op) => ({ ...op, when: '${ false }' })) })

    await dispatchAction(action, { customPayload: { namespace: 'team-a', subject: 'alice' }, resourcesRefs: rbacRefs() }, ctx)

    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('an op with okStatuses ["409"]: the Role is already there, so the binding is still written and the set succeeds', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce({ ok: false, status: 409, text: () => Promise.resolve('{"kind":"Status","reason":"AlreadyExists","message":"roles.rbac.authorization.k8s.io \\"team-a-viewer\\" already exists","code":409}') })
      .mockResolvedValueOnce({ ok: true, status: 201, text: () => Promise.resolve('{}') })
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: opsResolveJq() })
    const base = opsAction()
    const action = opsAction({ ops: [{ ...base.ops![0], okStatuses: ['409'] }, { ...base.ops![1], okStatuses: ['409'] }] })

    await dispatchAction(action, { customPayload: { namespace: 'team-a', subject: 'alice' }, resourcesRefs: rbacRefs() }, ctx)

    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(ctx.notification.success).toHaveBeenCalled()
    expect(ctx.navigate).toHaveBeenCalledWith('/settings/access/alice')
  })

  it('tells the Form the submit succeeded, before the drawer closes and the page moves on, only when ALL ops applied', async () => {
    const order: string[] = []
    const onSucceeded = vi.fn(() => { order.push('succeeded') })
    const ctx = makeCtx({
      closeDrawer: vi.fn(() => { order.push('close') }),
      navigate: vi.fn(() => { order.push('navigate') }),
      resolveJq: opsResolveJq(),
    })
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(fakeResponse(true, '{}'))))
    await dispatchAction(opsAction(), { customPayload: { namespace: 'team-a', subject: 'alice' }, onSucceeded, resourcesRefs: rbacRefs() }, ctx)
    expect(order).toEqual(['succeeded', 'close', 'navigate'])

    // The second write fails: a partial set is not success.
    const partial = vi.fn()
    vi.stubGlobal('fetch', vi.fn().mockResolvedValueOnce(fakeResponse(true, '{}')).mockResolvedValue(fakeResponse(false, '{}')))
    await dispatchAction(opsAction(), { customPayload: { namespace: 'team-a', subject: 'alice' }, onSucceeded: partial, resourcesRefs: rbacRefs() }, makeCtx({ resolveJq: opsResolveJq() }))
    expect(partial).not.toHaveBeenCalled()
  })

  it('declined set confirm: NOTHING is dispatched and no navigation happens', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ confirm: vi.fn(() => Promise.resolve(false)), resolveJq: opsResolveJq() })

    await dispatchAction(
      opsAction(),
      { customPayload: { namespace: 'team-a', subject: 'alice' }, resourcesRefs: rbacRefs() },
      ctx
    )

    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.navigate).not.toHaveBeenCalled()
  })

  it('stop-on-first-error: a failed op halts the set — the later op never fires, no navigate', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(fakeResponse(false, '{"message":"boom"}'))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: opsResolveJq() })

    await dispatchAction(
      opsAction(),
      { customPayload: { namespace: 'team-a', subject: 'alice' }, resourcesRefs: rbacRefs() },
      ctx
    )

    // The Role POST fails → the RoleBinding POST never fires; honest partial-state toast; no redirect.
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(ctx.notification.error).toHaveBeenCalled()
    expect(ctx.navigate).not.toHaveBeenCalled()
  })

  it('an op with an unknown resourceRefId is a config error: no confirm, nothing dispatched', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx({ confirm, resolveJq: opsResolveJq() })

    await dispatchAction(
      opsAction(),
      // The SECOND op's ref is missing — even a mid-list config error must dispatch nothing.
      { customPayload: { namespace: 'team-a', subject: 'alice' }, resourcesRefs: refs([roleRef]) },
      ctx
    )

    expect(confirm).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('an op referencing a non-mutating (GET) ref is a config error: nothing dispatched', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx({ confirm, resolveJq: opsResolveJq() })

    await dispatchAction(
      opsAction(),
      { customPayload: { namespace: 'team-a', subject: 'alice' }, resourcesRefs: refs([roleRef, { ...bindingRef, verb: 'GET' as const }]) },
      ctx
    )

    expect(confirm).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('ops + fanOutPath is a config error (mutually exclusive): nothing dispatched', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(true))
    const ctx = makeCtx({ confirm, resolveJq: opsResolveJq() })

    await dispatchAction(
      opsAction({ fanOutPath: 'subjects' }),
      { customPayload: { namespace: 'team-a', subject: 'alice', subjects: ['alice'] }, resourcesRefs: rbacRefs() },
      ctx
    )

    expect(confirm).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalled()
  })
})

// A user and its access grants: one DELETE of the user, and one DELETE per grant of a list whose length
// the CR cannot know. The user's op is first; the grants' op names the array field it expands over.
const deleteRef = (id: string, resource: string) => ({ allowed: true, id, path: `/call?apiVersion=v1&resource=${resource}`, payload: {}, verb: 'DELETE' as const })
const userAndGrants = (): RestAction => ({
  headers: [],
  id: 'a2',
  ops: [
    { payloadToOverride: [{ name: 'metadata.name', value: '${ .json.user }' }], resourceRefId: 'delete-user' },
    { fanOutPath: 'grants', payloadToOverride: [{ name: 'metadata.name', value: '${ .json.grants }' }, { name: 'metadata.namespace', value: '${ .json.user }' }], resourceRefId: 'delete-grant' },
  ],
  resourceRefId: 'delete-user',
  type: 'rest',
})
const grantsJq = () => vi.fn((expr: string, vals: Record<string, unknown>): Promise<string> => {
  const json = vals.json as { grants: string; user: string }
  return Promise.resolve(expr.includes('.json.grants') ? json.grants : json.user)
})

describe('dispatchAction: an op with fanOutPath expands over an array of the submitted values', () => {
  afterEach(() => { vi.unstubAllGlobals() })

  it('one write for the user and one per grant, behind ONE confirm that lists every one', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(true))
    await dispatchAction(userAndGrants(), { customPayload: { grants: ['g-a', 'g-b', 'g-c'], user: 'alice' }, resourcesRefs: refs([deleteRef('delete-user', 'users'), deleteRef('delete-grant', 'rolebindings')]) }, makeCtx({ confirm, resolveJq: grantsJq() }))
    expect(confirm).toHaveBeenCalledTimes(1)
    const [[asked]] = confirm.mock.calls as unknown as Array<[{ count?: number; ops?: unknown[] }]>
    expect(asked.count ?? asked.ops?.length).toBe(4)
    const urls = fetchMock.mock.calls.map((call) => (call as unknown as [string])[0])
    expect(urls).toEqual([
      'http://sp/call?apiVersion=v1&resource=users&name=alice',
      'http://sp/call?apiVersion=v1&resource=rolebindings&name=g-a&namespace=alice',
      'http://sp/call?apiVersion=v1&resource=rolebindings&name=g-b&namespace=alice',
      'http://sp/call?apiVersion=v1&resource=rolebindings&name=g-c&namespace=alice',
    ])
  })

  it('a user with NO grants is just the user: an empty array adds no write', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    await dispatchAction(userAndGrants(), { customPayload: { grants: [], user: 'alice' }, resourcesRefs: refs([deleteRef('delete-user', 'users'), deleteRef('delete-grant', 'rolebindings')]) }, makeCtx({ resolveJq: grantsJq() }))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('stops at the first refusal and says so: the writes after it are never sent', async () => {
    const fetchMock = vi.fn()
      .mockResolvedValueOnce(fakeResponse(true, '{}'))
      .mockResolvedValueOnce(fakeResponse(false, '{"message":"forbidden","status":403}'))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: grantsJq() })
    await dispatchAction(userAndGrants(), { customPayload: { grants: ['g-a', 'g-b'], user: 'alice' }, resourcesRefs: refs([deleteRef('delete-user', 'users'), deleteRef('delete-grant', 'rolebindings')]) }, ctx)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('CONTROL: a fanOutPath that names no array dispatches NOTHING', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: grantsJq() })
    await dispatchAction(userAndGrants(), { customPayload: { grants: 'g-a', user: 'alice' }, resourcesRefs: refs([deleteRef('delete-user', 'users'), deleteRef('delete-grant', 'rolebindings')]) }, ctx)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('CONTROL: an op without fanOutPath is one write, as before', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const action = userAndGrants()
    delete action.ops?.[1].fanOutPath
    // Without the expansion the value is used as it is, so it has to be one name: a list is no object's name.
    await dispatchAction(action, { customPayload: { grants: 'g-a', user: 'alice' }, resourcesRefs: refs([deleteRef('delete-user', 'users'), deleteRef('delete-grant', 'rolebindings')]) }, makeCtx({ resolveJq: grantsJq() }))
    expect(fetchMock).toHaveBeenCalledTimes(2)
  })
})

// An action with no submitted values (a Button has no form) names the array it expands over in its OWN `payload`.
const ownList = (payload: Record<string, unknown> | undefined): RestAction => ({
  headers: [],
  id: 'a3',
  ops: [{ fanOutPath: 'names', payloadToOverride: [{ name: 'metadata.name', value: '${ .json.names }' }], resourceRefId: 'delete-item' }],
  ...(payload ? { payload } : {}),
  resourceRefId: 'delete-item',
  type: 'rest',
})
const namesJq = () => vi.fn((_expr: string, vals: Record<string, unknown>): Promise<string> => Promise.resolve((vals.json as { names: string }).names))

describe('dispatchAction: an op with fanOutPath on an action with no submitted values reads its array from the action\'s own payload', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const itemRefs = () => refs([deleteRef('delete-item', 'items')])

  it('one write per element of the payload array, in order', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    await dispatchAction(ownList({ names: ['a', 'b', 'c'] }), { resourcesRefs: itemRefs() }, makeCtx({ resolveJq: namesJq() }))
    expect(fetchMock.mock.calls.map((call) => (call as unknown as [string])[0])).toEqual([
      'http://sp/call?apiVersion=v1&resource=items&name=a',
      'http://sp/call?apiVersion=v1&resource=items&name=b',
      'http://sp/call?apiVersion=v1&resource=items&name=c',
    ])
  })

  it('an empty array is no write, and no write at all is the existing "nothing to do" refusal', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const ctx = makeCtx({ resolveJq: namesJq() })
    await dispatchAction(ownList({ names: [] }), { resourcesRefs: itemRefs() }, ctx)
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalled()
  })

  it('CONTROL: a payload without the array, or with a non-array, dispatches NOTHING (as a missing submitted array does)', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    for (const payload of [undefined, {}, { names: 'a' }]) {
      const ctx = makeCtx({ resolveJq: namesJq() })
      // eslint-disable-next-line no-await-in-loop -- one dispatch per case
      await dispatchAction(ownList(payload), { resourcesRefs: itemRefs() }, ctx)
      expect(ctx.notification.error).toHaveBeenCalled()
    }
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('an op with no fanOutPath reads `.json` from the payload too: one write, named from it', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const single: RestAction = { ...ownList({ one: 'solo' }), ops: [{ payloadToOverride: [{ name: 'metadata.name', value: '${ .json.one }' }], resourceRefId: 'delete-item' }] }
    const jq = vi.fn((_expr: string, vals: Record<string, unknown>): Promise<string> => Promise.resolve((vals.json as { one: string }).one))
    await dispatchAction(single, { resourcesRefs: itemRefs() }, makeCtx({ resolveJq: jq }))
    expect(fetchMock.mock.calls.map((call) => (call as unknown as [string])[0])).toEqual(['http://sp/call?apiVersion=v1&resource=items&name=solo'])
  })

  it('CONTROL: submitted values still win over the payload', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    await dispatchAction(ownList({ names: ['a', 'b'] }), { customPayload: { names: ['x'] }, resourcesRefs: itemRefs() }, makeCtx({ resolveJq: namesJq() }))
    expect(fetchMock.mock.calls.map((call) => (call as unknown as [string])[0])).toEqual(['http://sp/call?apiVersion=v1&resource=items&name=x'])
  })
})

describe('dispatchAction: a typed-name gate on a set of ops', () => {
  afterEach(() => { vi.unstubAllGlobals() })
  const gated = (): RestAction => ({ ...userAndGrants(), confirmation: { message: 'Remove alice and their grants?', okLabel: 'Remove', title: 'Remove alice?', typeToConfirm: { value: 'alice' } } })
  const both = () => refs([deleteRef('delete-user', 'users'), deleteRef('delete-grant', 'rolebindings')])

  it('hands the set\'s ONE confirmation the typed-name word, and sends nothing when it is not confirmed', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(false))
    await dispatchAction(gated(), { customPayload: { grants: ['g-a', 'g-b'], user: 'alice' }, resourcesRefs: both() }, makeCtx({ confirm, resolveJq: grantsJq() }))
    expect(confirm).toHaveBeenCalledTimes(1)
    const [[, asked]] = confirm.mock.calls as unknown as Array<[unknown, { typeToConfirm?: { value: string } }]>
    expect(asked.typeToConfirm).toEqual({ value: 'alice' })
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('once confirmed the whole set is sent, behind that one confirmation', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(fakeResponse(true, '{}')))
    vi.stubGlobal('fetch', fetchMock)
    const confirm = vi.fn(() => Promise.resolve(true))
    await dispatchAction(gated(), { customPayload: { grants: ['g-a', 'g-b'], user: 'alice' }, resourcesRefs: both() }, makeCtx({ confirm, resolveJq: grantsJq() }))
    expect(confirm).toHaveBeenCalledTimes(1)
    expect(fetchMock).toHaveBeenCalledTimes(3)
  })

  it('CONTROL: a set with no typed-name asks for none', async () => {
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(fakeResponse(true, '{}'))))
    const confirm = vi.fn(() => Promise.resolve(true))
    await dispatchAction(userAndGrants(), { customPayload: { grants: ['g-a'], user: 'alice' }, resourcesRefs: both() }, makeCtx({ confirm, resolveJq: grantsJq() }))
    const [[, asked]] = confirm.mock.calls as unknown as Array<[unknown, { typeToConfirm?: unknown } | undefined]>
    expect(asked?.typeToConfirm).toBeUndefined()
  })
})
