// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- `${field}` is the placeholder syntax under test */
/**
 * THE `service` ACTION, through the dispatcher. Each test is one thing a person or a reviewer relies on: where the
 * request goes and with whose values, that one click is one request, what each refusal says, what a broken
 * connection says, and that a public page sends nothing. The call itself (where the token may go) is proved in
 * transport/serviceCall.test.ts; here it is the real call over a fake fetch, so the two are tested together.
 */
import { render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { createServiceCall } from '../transport/serviceCall'
import { createServiceCredential } from '../transport/serviceCredential'
import type { ResourcesRefs, WidgetAction } from '../types/Widget'

import { dispatchAction, type ActionContext } from './useHandleActions'

const ENTRY = { prefix: '/groups/api/v1' }

const answer = (status: number, body: unknown = {}, headers: Record<string, string> = {}): Response =>
  new Response(status === 204 ? null : JSON.stringify(body), { headers, status })

const makeCtx = (over: Partial<ActionContext> = {}, fetchImpl: typeof fetch = () => Promise.resolve(answer(200))): ActionContext => ({
  apiBaseUrl: 'http://sp',
  closeDrawer: vi.fn(),
  closeModal: vi.fn(),
  confirm: vi.fn(() => Promise.resolve(true)),
  eventsBaseUrl: 'http://ev',
  getAccessToken: vi.fn(() => 'SESSION'),
  invalidateQueries: vi.fn(() => Promise.resolve()),
  message: { destroy: vi.fn(), loading: vi.fn() } as unknown as ActionContext['message'],
  navigate: vi.fn(),
  notification: { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() } as unknown as ActionContext['notification'],
  openDrawer: vi.fn(),
  openModal: vi.fn(),
  provenanceEnabled: false,
  registerCleanup: vi.fn(),
  reloadRoutes: vi.fn(),
  resolveJq: vi.fn((expr: string, values: Record<string, unknown> = {}) => Promise.resolve(((values.json ?? {}) as Record<string, unknown>)[/\.json\.(\w+)/.exec(expr)?.[1] ?? ''] ?? expr)),
  service: createServiceCall({ groups: ENTRY }, { tokenFor: () => Promise.resolve('SESSION') }, fetchImpl),
  setLoading: vi.fn(),
  subscribeSse: vi.fn(() => () => undefined),
  supportsCallProvenance: () => Promise.resolve(false),
  writes: true,
  ...over,
})

const refs: ResourcesRefs = { items: [] }
const del: WidgetAction = { id: 'delete', method: 'DELETE', path: '/groups/${id}', query: { people: '${people}' }, service: 'groups', type: 'service' }
const create: WidgetAction = { id: 'create', method: 'POST', path: '/groups', payloadToOverride: [{ name: 'kind', value: 'group' }, { name: 'name', value: '${.json.name}' }], service: 'groups', type: 'service' }

const go = (action: WidgetAction, ctx: ActionContext, customPayload?: Record<string, unknown>) =>
  dispatchAction(action, { customPayload, resourcesRefs: refs }, ctx)

const errorTitle = (ctx: ActionContext) => (ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { description: React.ReactNode; message: string } | undefined
const shown = (node: React.ReactNode): string => {
  const { container, unmount } = render(<div>{node}</div>)
  const text = container.textContent ?? ''
  unmount()

  return text
}

afterEach(() => { vi.unstubAllGlobals() })

describe('what is sent', () => {
  it('one click is one request, to the service under its prefix, with the row’s own values and the person’s token', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(204)))
    const ctx = makeCtx({}, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [[url, init]] = fetchMock.mock.calls
    expect(url).toBe('/groups/api/v1/groups/ops?people=5')
    expect(init?.method).toBe('DELETE')
    expect((init?.headers as Record<string, string>).Authorization).toBe('Bearer SESSION')
    expect(init).not.toHaveProperty('body')
  })

  it('a row action uses its OWN row: two rows give two different requests', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(204)))
    const ctx = makeCtx({}, fetchMock)
    await go(del, ctx, { id: 'a', people: 1 })
    await go(del, ctx, { id: 'b', people: 2 })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual(['/groups/api/v1/groups/a?people=1', '/groups/api/v1/groups/b?people=2'])
  })

  it('a value that tries to leave its segment stays one segment', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(204)))
    await go(del, makeCtx({}, fetchMock), { id: '../../../call', people: '5&admin=true' })
    expect(fetchMock.mock.calls[0][0]).toBe('/groups/api/v1/groups/..%2F..%2F..%2Fcall?people=5%26admin%3Dtrue')
  })

  it('a value that is `..` is refused and nothing is sent', async () => {
    const fetchMock = vi.fn()
    const ctx = makeCtx({}, fetchMock)
    await go(del, ctx, { id: '..', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledOnce()
  })

  it('a placeholder with no value sends nothing and says so', async () => {
    const fetchMock = vi.fn()
    const ctx = makeCtx({}, fetchMock)
    await go(del, ctx, { id: 'ops' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(shown(errorTitle(ctx)?.description)).toMatch(/needs a value that isn’t here/)
  })

  it('the page’s parameters fill what the row lacks', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(204)))
    await go(del, makeCtx({ pageParams: { id: 'from-page' } }, fetchMock), { people: 1 })
    expect(fetchMock.mock.calls[0][0]).toBe('/groups/api/v1/groups/from-page?people=1')
  })

  it('a create sends the form’s value in the body as JSON', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(201, { id: 'new' })))
    await go(create, makeCtx({}, fetchMock), { name: 'ops' })
    const [[url, init]] = fetchMock.mock.calls
    expect(url).toBe('/groups/api/v1/groups')
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '{}')).toEqual({ kind: 'group', name: 'ops' })
  })

  it('an action with no form (a row action, a Button) builds its body from payloadToOverride alone', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(201, { id: 'new' })))
    const action = { ...create, payloadToOverride: [{ name: 'kind', value: 'group' }, { name: 'spec.size', value: '${.json.size}' }] } as WidgetAction
    await dispatchAction(action, { resourcesRefs: refs }, makeCtx({}, fetchMock))
    const [[, init]] = fetchMock.mock.calls
    expect(JSON.parse(typeof init?.body === 'string' ? init.body : '{}')).toEqual({ kind: 'group', spec: { size: '${.json.size}' } })
  })

  it('is confirmed first, and a declined confirmation sends nothing', async () => {
    const fetchMock = vi.fn()
    const ctx = makeCtx({ confirm: vi.fn(() => Promise.resolve(false)) }, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(ctx.confirm).toHaveBeenCalledOnce()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.setLoading).toHaveBeenLastCalledWith(false)
  })
})

describe('what must not be sent', () => {
  it('a public page (no writes) sends nothing and says to sign in', async () => {
    const fetchMock = vi.fn()
    const ctx = makeCtx({ writes: false }, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.confirm).not.toHaveBeenCalled()
    expect(ctx.notification.info).toHaveBeenCalledOnce()
  })

  it('a context with no service call sends nothing', async () => {
    const fetchMock = vi.fn()
    const ctx = makeCtx({ service: undefined }, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.info).toHaveBeenCalledOnce()
  })

  it('a service the install does not list sends nothing and says so', async () => {
    const fetchMock = vi.fn()
    const ctx = makeCtx({}, fetchMock)
    await go({ ...del, service: 'other' }, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(shown(errorTitle(ctx)?.description)).toMatch(/aren’t set up on this installation/)
  })

  it('a path that would leave the prefix sends nothing', async () => {
    const fetchMock = vi.fn()
    const ctx = makeCtx({}, fetchMock)
    await go({ ...del, path: '/../../call' }, ctx, { people: 1 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(ctx.notification.error).toHaveBeenCalledOnce()
  })
})

describe('what a refusal says', () => {
  const refuse = async (status: number, body: unknown, action: WidgetAction = del, headers: Record<string, string> = {}) => {
    const ctx = makeCtx({}, () => Promise.resolve(answer(status, body, headers)))
    await go(action, ctx, { id: 'ops', people: 5 })
    return ctx
  }

  it('never shows the service’s own text, whatever its status', async () => {
    for (const status of [400, 403, 404, 409, 422, 500, 503]) {
      // eslint-disable-next-line no-await-in-loop
      const ctx = await refuse(status, { message: 'in_use: SECRET-INTERNAL-DETAIL', reason: 'Conflict' })
      expect(shown(errorTitle(ctx)?.description)).not.toContain('SECRET-INTERNAL-DETAIL')
      expect(errorTitle(ctx)?.message).toBe('Not done')
    }
  })

  it('says the action’s own sentence for the case that matches, by the start of the service’s code', async () => {
    const action = {
      ...del,
      errorMessageCases: [{ fallback: 'The group is still used.', key: 'app.test.never-in-catalog', status: '409', when: '${.response.message | startswith("in_use")}' }],
    } as WidgetAction
    const ctx = makeCtx({ resolveJq: vi.fn(() => Promise.resolve(true)) }, () => Promise.resolve(answer(409, { message: 'in_use: 3 bindings' })))
    await go(action, ctx, { id: 'ops', people: 5 })
    expect(shown(errorTitle(ctx)?.description)).toContain('The group is still used.')
  })

  it('a permission refusal and any other refusal each have their own plain sentence', async () => {
    const forbidden = shown(errorTitle(await refuse(403, {}))?.description)
    const other = shown(errorTitle(await refuse(500, {}))?.description)
    expect(forbidden).toMatch(/permission/)
    expect(other).toMatch(/did not go through/)
  })

  it('shows what stands in the way as links where the action says so, and as text otherwise', async () => {
    const action = { ...del, causeLinks: [{ parts: ['namespace', 'name'], path: '/rolebindings/${namespace}/${name}', reason: 'RoleBinding', split: '/' }] } as WidgetAction
    const body = { details: { causes: [
      { field: 'orders/orders-readers', message: 'names this group', reason: 'RoleBinding' },
      { field: 'orphan', message: 'also', reason: 'Other' },
    ] },
    message: 'in_use: x' }
    const ctx = await refuse(409, body, action)
    render(<div>{errorTitle(ctx)?.description}</div>)
    const link = screen.getByRole('link', { name: 'orders/orders-readers' })
    expect(link.getAttribute('href')).toBe('/rolebindings/orders/orders-readers')
    // It lists causes, so it stays until closed.
    expect((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0]).toMatchObject({ duration: 0 })
    expect(screen.queryByRole('link', { name: 'orphan' })).toBeNull()
    expect(document.body.textContent).toContain('orphan: also')
    link.click()
    expect(ctx.navigate).toHaveBeenCalledWith('/rolebindings/orders/orders-readers')
  })

  it('shows a cause as the entry\'s own sentence, linked, without the service\'s message beside it; a cause that does not fit is today\'s text', async () => {
    const action = { ...del, causeLinks: [{ label: 'Declared by ${name} in ${namespace}', parts: ['namespace', 'name'], path: '/objects/${namespace}/${name}', reason: 'GroupMembership', split: '/' }] } as WidgetAction
    const body = { details: { causes: [
      { field: 'orders/orders-readers', message: 'English from the service', reason: 'GroupMembership' },
      { field: 'no-slash', message: 'does not cut', reason: 'GroupMembership' },
      { field: 'x/<b>y', message: 'markup', reason: 'GroupMembership' },
    ] },
    message: 'from_installation_settings: x' }
    const ctx = await refuse(403, body, action)
    render(<div>{errorTitle(ctx)?.description}</div>)
    const link = screen.getByRole('link', { name: 'Declared by orders-readers in orders' })
    expect(link.getAttribute('href')).toBe('/objects/orders/orders-readers')
    expect(document.body.textContent).not.toContain('English from the service')
    // control: a cause the entry cannot cut is the field and the service's message, as before
    expect(document.body.textContent).toContain('no-slash: does not cut')
    expect(screen.queryByRole('link', { name: 'no-slash' })).toBeNull()
    // a value is text: no element is made from it
    expect(document.body.querySelector('b')).toBeNull()
    expect(document.body.textContent).toContain('Declared by <b>y in x')
  })

  it('a cause that names nothing (no field) is not listed under the action’s own sentence, and the service’s text stays out', async () => {
    const body = { details: { causes: [{ message: 'SECRET-SERVICE-SENTENCE', reason: 'last_one' }] }, kind: 'Status', message: 'last_one: SECRET-SERVICE-SENTENCE' }
    const ctx = await refuse(409, body, { ...del, errorMessage: 'This is the last one.' })
    expect(shown(errorTitle(ctx)?.description)).toBe('This is the last one.')
    expect((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0]).not.toHaveProperty('duration')
    // control: a cause that names something is listed under the same sentence
    const named = { details: { causes: [{ field: 'orders/readers', message: 'names it', reason: 'RoleBinding' }] }, kind: 'Status', message: 'in_use: x' }
    expect(shown(errorTitle(await refuse(409, named, { ...del, errorMessage: 'It is in use.' }))?.description)).toContain('orders/readers: names it')
  })

  it('a refusal with no causes closes by itself, like any other', async () => {
    const ctx = await refuse(409, { message: 'in_use: x' })
    expect((ctx.notification.error as ReturnType<typeof vi.fn>).mock.calls[0][0]).not.toHaveProperty('duration')
  })

  it.each([400, 422])('a Status answering %i: its own sentence, which promises nothing about what changed and points at no Details', async (status) => {
    const ctx = await refuse(status, { kind: 'Status', message: 'the service’s own words', reason: 'BadRequest' })
    const text = shown(errorTitle(ctx)?.description)
    expect(text).toBe('The service didn’t accept this request.')
    expect(text).not.toContain('Details')
  })

  it('says when to try again if the refusal asked for a wait, and does not retry', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(answer(429, {}, { 'Retry-After': '30' })))
    const ctx = makeCtx({}, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(shown(errorTitle(ctx)?.description)).toContain('Try again in 30 seconds.')
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('an expired session is the session resume, not a toast', async () => {
    const onUnauthorized = vi.fn()
    const ctx = makeCtx({ onUnauthorized }, () => Promise.resolve(answer(401, { reason: 'Unauthorized' })))
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(onUnauthorized).toHaveBeenCalledOnce()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('a Form that takes a failure over shows it inline, with the action’s sentence and not the service’s text', async () => {
    const onFailed = vi.fn(() => true)
    const ctx = makeCtx({}, () => Promise.resolve(answer(503, { message: 'SECRET' }, { 'Retry-After': '5' })))
    await dispatchAction(create, { customPayload: { name: 'x' }, onFailed, resourcesRefs: refs }, ctx)
    expect(onFailed).toHaveBeenCalledOnce()
    const failure = (onFailed.mock.calls[0] as unknown[])[0] as { message: string; retryAfter?: number; status: number }
    expect(failure.status).toBe(503)
    expect(failure.message).toBe('')
    expect(failure.retryAfter).toBe(5)
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })
})

describe('other answers that mean nobody knows whether it was done', () => {
  const status = (reason: string, kind = 'Status') => ({ details: { causes: [{ reason }] }, kind, message: 'SECRET-SERVICE-TEXT', reason })
  const run = async (code: number, body: unknown, action: WidgetAction = del, headers: Record<string, string> = {}) => {
    const fetchMock = vi.fn(() => Promise.resolve(answer(code, body, headers)))
    const ctx = makeCtx({}, fetchMock)
    await go(action, ctx, { id: 'ops', people: 5 })

    return { ctx, fetchMock }
  }
  const unknown = (ctx: ActionContext) => {
    const call = (ctx.notification.warning as ReturnType<typeof vi.fn>).mock.calls[0]?.[0] as { description: string; message: string } | undefined

    return call
  }

  it('a Status that says OutcomeUnknown (a 503 from the service) reads as not sure, rereads, sends once, offers no wait', async () => {
    const { ctx, fetchMock } = await run(503, status('OutcomeUnknown'), del, { 'Retry-After': '30' })
    expect(unknown(ctx)?.message).toBe('Not sure this was done')
    expect(unknown(ctx)?.description).toMatch(/isn’t known whether the change was made/)
    expect(unknown(ctx)?.description).not.toMatch(/Try again in|SECRET/)
    expect(ctx.invalidateQueries).toHaveBeenCalledOnce()
    expect(ctx.notification.error).not.toHaveBeenCalled()
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([502, 504])('a %i with no Status in the body reads the same', async (code) => {
    for (const body of [{}, { message: 'upstream timed out' }]) {
      // eslint-disable-next-line no-await-in-loop
      const { ctx, fetchMock } = await run(code, body)
      expect(unknown(ctx)?.message).toBe('Not sure this was done')
      expect(ctx.invalidateQueries).toHaveBeenCalledOnce()
      expect(ctx.notification.error).not.toHaveBeenCalled()
      expect(fetchMock).toHaveBeenCalledTimes(1)
    }
  })

  it('an errorMessageCases entry gives its own sentence, and the title stays', async () => {
    const action = { ...del, errorMessageCases: [{ fallback: 'The groups service may have done it.', key: 'app.test.never-in-catalog', status: '503', when: '${true}' }] } as WidgetAction
    const ctx = makeCtx({ resolveJq: vi.fn(() => Promise.resolve(true)) }, () => Promise.resolve(answer(503, status('OutcomeUnknown'))))
    await go(action, ctx, { id: 'ops', people: 5 })
    expect(unknown(ctx)).toMatchObject({ description: 'The groups service may have done it.', message: 'Not sure this was done' })
  })

  it.each([
    ['a 503 with a Status and another reason', 503, status('Unavailable')],
    ['a 502 with a Status', 502, status('BadGateway')],
    ['a 504 with a Status', 504, status('Timeout')],
    ['a 500 with no Status', 500, {}],
  ])('%s still means nothing changed: Not done', async (_name, code, body) => {
    const { ctx } = await run(code, body)
    expect(errorTitle(ctx)?.message).toBe('Not done')
    expect(ctx.notification.warning).not.toHaveBeenCalled()
  })

  it('onErrorSetExtras runs for a refusal, so the page can show it', async () => {
    const setActionExtras = vi.fn()
    const action = { ...del, onErrorSetExtras: { refused: 'yes', why: '${.response.details.causes[0].reason}' } } as unknown as WidgetAction
    const ctx = makeCtx({ resolveJq: vi.fn((expr: string) => Promise.resolve(expr)), setActionExtras }, () => Promise.resolve(answer(409, status('in_use'))))
    await go(action, ctx, { id: 'ops', people: 5 })
    expect(setActionExtras).toHaveBeenCalledWith(expect.objectContaining({ refused: 'yes' }))
  })
})

describe('a connection that breaks after sending', () => {
  it('says nobody knows whether it was done, rereads, and never sends again', async () => {
    const fetchMock = vi.fn(() => Promise.reject(new TypeError('Failed to fetch')))
    const ctx = makeCtx({}, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(ctx.notification.warning).toHaveBeenCalledOnce()
    const note = (ctx.notification.warning as ReturnType<typeof vi.fn>).mock.calls[0][0] as { description: string; message: string }
    expect(note.message).toBe('Not sure this was done')
    expect(note.description).toMatch(/it isn’t known whether the change was made\. The page was refreshed\. Check it before trying again\./)
    expect(ctx.invalidateQueries).toHaveBeenCalledOnce()
    expect(ctx.notification.success).not.toHaveBeenCalled()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })
})

const NOW_S = Math.floor(Date.now() / 1000)
const jwt = (iat: number) => `h.${btoa(JSON.stringify({ auth_time: iat })).replace(/=+$/, '')}.s`
const stepUpCtx = (entry: { acr?: string; maxAgeSeconds?: number }, held: { token: string } | null, fetchImpl: typeof fetch) => {
  const needed = { acr: 'gold', kind: 'needed' as const }
  const decision = held ? { acr: 'gold', credential: { ...held, acr: 'gold', expiresAt: Date.now() + 600_000, username: 'u' }, kind: 'held' as const } : needed
  const stepUp = { decide: vi.fn(() => Promise.resolve(decision)), recheck: vi.fn(() => decision), require: vi.fn(() => Promise.resolve()) }
  const ctx = makeCtx({ stepUp: stepUp as unknown as ActionContext['stepUp'] }, fetchImpl)
  ctx.service = createServiceCall({ groups: { ...ENTRY, ...entry } }, { tokenFor: () => Promise.resolve('SESSION') }, fetchImpl)

  return { ctx, stepUp }
}

describe('a service that asks for a second factor', () => {
  it('asks before anything is sent when none is held, and sends nothing', async () => {
    const fetchMock = vi.fn()
    const { ctx, stepUp } = stepUpCtx({ acr: 'gold' }, null, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(ctx.confirm).toHaveBeenCalledOnce()
    expect((ctx.confirm as ReturnType<typeof vi.fn>).mock.calls[0][4]).toMatchObject({ acr: 'gold' })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(stepUp.require).toHaveBeenCalledOnce()
  })

  it('sends one request when a fresh verification is held', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(answer(204)))
    const { ctx } = stepUpCtx({ acr: 'gold', maxAgeSeconds: 300 }, { token: jwt(NOW_S - 10) }, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it('asks again when the held verification is older than the entry allows', async () => {
    const fetchMock = vi.fn()
    const { ctx, stepUp } = stepUpCtx({ acr: 'gold', maxAgeSeconds: 300 }, { token: jwt(NOW_S - 3600) }, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(stepUp.require).toHaveBeenCalledOnce()
  })

  it('a refusal that asks for a stronger sign-in starts the flow, shows no error, and is not sent again', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(answer(403, { message: 'krateo:step-up-required acr=gold capability=groups.delete;' })))
    const { ctx, stepUp } = stepUpCtx({}, null, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(stepUp.require).toHaveBeenCalledOnce()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('an entry that asks for nothing is not gated', async () => {
    const fetchMock = vi.fn(() => Promise.resolve(answer(204)))
    const { ctx, stepUp } = stepUpCtx({}, null, fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(stepUp.require).not.toHaveBeenCalled()
  })
})

describe('a service that names an audience', () => {
  const entry = { acr: 'gold', audience: 'groups', maxAgeSeconds: 300 }
  const withExchange = (exchange: (audience: string, token: string) => Promise<string>, fetchImpl: typeof fetch, held: { token: string } | null = { token: jwt(NOW_S - 10) }) => {
    const made = stepUpCtx(entry, held, fetchImpl)
    made.ctx.service = createServiceCall({ groups: { ...ENTRY, ...entry } }, createServiceCredential(() => 'SESSION', exchange), fetchImpl)

    return made
  }
  const refused = (reason: string) => Promise.reject(Object.assign(new Error('x'), { reason }))

  it('sends the exchanged token, made from the verified step-up token, and never the session’s', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(204)))
    const exchange = vi.fn((_audience: string, _token: string) => Promise.resolve('AUD-TOKEN'))
    const held = { token: jwt(NOW_S - 10) }
    const { ctx } = withExchange(exchange, fetchMock, held)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(exchange).toHaveBeenCalledOnce()
    expect(exchange).toHaveBeenCalledWith('groups', held.token)
    expect((fetchMock.mock.calls[0][1]?.headers as Record<string, string>).Authorization).toBe('Bearer AUD-TOKEN')
    expect(JSON.stringify(fetchMock.mock.calls)).not.toContain('SESSION')
  })

  it('with no verification held it asks for the code first: no exchange, no request', async () => {
    const fetchMock = vi.fn()
    const exchange = vi.fn()
    const { ctx, stepUp } = withExchange(exchange, fetchMock, null)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(exchange).not.toHaveBeenCalled()
    expect(fetchMock).not.toHaveBeenCalled()
    expect(stepUp.require).toHaveBeenCalledOnce()
  })

  it.each(['stepup_missing', 'stepup_stale'])('an exchange refused as %s asks for the code and sends nothing', async (reason) => {
    const fetchMock = vi.fn()
    const { ctx, stepUp } = withExchange(() => refused(reason), fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(stepUp.require).toHaveBeenCalledOnce()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })

  it('audience_not_allowed says changes are not set up on this installation, and sends nothing', async () => {
    const fetchMock = vi.fn()
    const { ctx } = withExchange(() => refused('audience_not_allowed'), fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(shown(errorTitle(ctx)?.description)).toBe('Changes to this aren’t set up on this installation.')
  })

  it('token_invalid is the session resume, not a toast', async () => {
    const onUnauthorized = vi.fn()
    const fetchMock = vi.fn()
    const { ctx } = withExchange(() => refused('token_invalid'), fetchMock)
    ctx.onUnauthorized = onUnauthorized
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(onUnauthorized).toHaveBeenCalledOnce()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('any other failed exchange sends nothing and says so', async () => {
    const fetchMock = vi.fn()
    const { ctx } = withExchange(() => refused('other'), fetchMock)
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(fetchMock).not.toHaveBeenCalled()
    expect(shown(errorTitle(ctx)?.description)).toMatch(/Couldn’t get permission/)
  })

  it('a verification older than the maximum age is asked for again BEFORE the exchange is called', async () => {
    const fetchMock = vi.fn()
    const exchange = vi.fn()
    const { ctx, stepUp } = withExchange(exchange, fetchMock, { token: jwt(NOW_S - 3600) })
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(exchange).not.toHaveBeenCalled()
    expect(stepUp.require).toHaveBeenCalledOnce()
  })

  it('the exchanged token is not kept: a second click exchanges again', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(204)))
    const issued = ['A1', 'A2']
    const exchange = vi.fn((_audience: string, _token: string) => Promise.resolve(issued.shift() ?? ''))
    const { ctx } = withExchange(exchange, fetchMock)
    await go(del, ctx, { id: 'a', people: 1 })
    await go(del, ctx, { id: 'b', people: 1 })
    expect(fetchMock.mock.calls.map(([, init]) => (init?.headers as Record<string, string>).Authorization)).toEqual(['Bearer A1', 'Bearer A2'])
  })
})

describe('a path is optional', () => {
  it('without one the request goes to the prefix itself, with no trailing slash', async () => {
    const fetchMock = vi.fn((_url: RequestInfo | URL, _init?: RequestInit) => Promise.resolve(answer(201, {})))
    const { path: _omitted, ...noPath } = create as WidgetAction & { path?: string }
    await go(noPath, makeCtx({}, fetchMock), { name: 'ops' })
    expect(fetchMock.mock.calls[0][0]).toBe('/groups/api/v1')
  })
})

describe('success', () => {
  it('says so, rereads what the page shows, and goes where the answer says', async () => {
    const action = { ...create, onSuccessNavigateTo: '${"/groups/" + .response.id}', successMessage: 'Group created.' } as WidgetAction
    const ctx = makeCtx({ resolveJq: vi.fn(() => Promise.resolve('/groups/new')) }, () => Promise.resolve(answer(201, { id: 'new' })))
    await dispatchAction(action, { customPayload: { name: 'ops' }, resourcesRefs: refs }, ctx)
    expect(ctx.notification.success).toHaveBeenCalledWith(expect.objectContaining({ description: 'Group created.' }))
    expect(ctx.invalidateQueries).toHaveBeenCalled()
    expect(ctx.navigate).toHaveBeenCalledWith('/groups/new')
  })

  it('an answer with no body is a success', async () => {
    const ctx = makeCtx({}, () => Promise.resolve(answer(204)))
    await go(del, ctx, { id: 'ops', people: 5 })
    expect(ctx.notification.success).toHaveBeenCalledOnce()
    expect(ctx.notification.error).not.toHaveBeenCalled()
  })
})
