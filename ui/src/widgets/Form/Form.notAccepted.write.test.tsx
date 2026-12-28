// @vitest-environment jsdom
/**
 * A submit that did not go through, with the REAL action runtime and only `fetch` faked: a cancelled confirmation, a refusal
 * (403, 409, 422) or a network error leaves every entry, and the next press writes ONCE, what the person sees. The write still
 * belongs to what was there when the form was opened: a change somebody else made to the same field since then is not overwritten.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { signedInTransport } from '../../transport/signedInTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'

import Form, { type FormWidgetData } from './Form'

vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
// The write's body is made by the server (/jq), so it takes a moment: the form draws its loading state before the confirmation asks.
vi.mock('../../utils/jq-expression', async (original) => ({
  ...await original<object>(),
  useResolveJqExpression: () => (_expression: string, values: { json?: object }) => new Promise((resolve) => { setTimeout(() => { resolve(values.json) }, 20) }),
}))
// The source reads the App context through `antd/es`, which here is another copy than the `antd` the test renders: join them.
vi.mock('antd/es/app/useApp', async () => ({ default: (await import('antd')).App.useApp }))
vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { EVENTS_API_BASE_URL: 'http://ev.test', SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } }, isLoading: false, refetch: () => Promise.resolve() }),
}))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ reloadRoutes: vi.fn(), routes: [], setRoutes: vi.fn() }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', { value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }), writable: true })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

type Spec = Record<string, string>
/** The object on the server, and every write sent to it. A PATCH is a JSON patch: its tests decide, as the API server's do. */
let server: Spec
let writes: unknown[]
let refusal: number | 'network' | null
let release: (() => void) | null
const reply = (status: number, body: unknown) => ({ headers: new Headers({ 'Content-Type': 'application/json' }), json: () => Promise.resolve(body), ok: status < 400, status, text: () => Promise.resolve(JSON.stringify(body)) }) as unknown as Response
const fakeFetch = async (url: unknown, init?: { body?: string; method?: string }) => {
  // Only the object's own reads and writes count: the audit record and the capabilities read go elsewhere.
  if (!String(url).includes('resource=things')) {
    // The read the action makes before it asks (`readFirst`) takes a moment: the form draws its loading state before the dialog.
    await new Promise<void>((resolve) => { setTimeout(resolve, 20) })
    return reply(200, {})
  }
  if ((init?.method ?? 'GET') === 'GET') { return reply(200, { spec: server }) }
  const patch = JSON.parse(init!.body!) as { op: string; path: string; value: string }[]
  writes.push(patch)
  // A server answers later, never in the same turn: the form draws its loading state in between.
  await new Promise<void>((resolve) => { setTimeout(resolve, 20) })
  await new Promise<void>((resolve) => {
    if (release === null) {
      resolve()
    } else {
      release = resolve
    }
  })
  if (refusal === 'network') { throw new TypeError('Failed to fetch') }
  if (refusal) { return reply(refusal, { code: refusal, kind: 'Status', message: 'refused', status: 'Failure' }) }
  const failed = patch.some((step) => step.op === 'test' && server[step.path.split('/').pop()!] !== step.value)
  if (failed) { return reply(422, { code: 422, kind: 'Status', message: 'the test failed', reason: 'Invalid', status: 'Failure' }) }
  for (const step of patch.filter(({ op }) => op === 'add')) { server[step.path.split('/').pop()!] = step.value }
  return reply(200, { spec: server })
}

beforeEach(() => {
  localStorage.clear()
  localStorage.setItem('K_user', JSON.stringify({ accessToken: 't', user: { displayName: 'Ada', username: 'ada' } }))
  server = { owner: 'ada', title: 'Alpha' }
  writes = []
  refusal = null
  release = null
  vi.stubGlobal('fetch', vi.fn(fakeFetch))
})
afterEach(() => {
  cleanup()
  document.body.innerHTML = ''
  vi.unstubAllGlobals()
})

const widgetData = (initialValues: Spec): FormWidgetData => ({
  // eslint-disable-next-line no-template-curly-in-string -- a jq expression, as a chart writes it
  actions: { rest: [{ headers: [], id: 'submit', loading: { display: true }, payloadToOverride: [{ name: 'spec', value: '${ .json }' }], readFirst: { mustHold: [], reads: [{ name: 'fresh', path: '/call?resource=fresh&name=a' }] }, requireConfirmation: true, resourceRefId: 'ref', type: 'rest' }] },
  initialValues,
  schema: { properties: { apiToken: { format: 'password', title: 'Token', type: 'string' }, owner: { title: 'Owner', type: 'string' }, title: { title: 'Title', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
})
const REFS = { items: [{ allowed: true, id: 'ref', path: '/call?apiVersion=composition.krateo.io%2Fv1&resource=things&name=a&namespace=ns', payload: { apiVersion: 'composition.krateo.io/v1', kind: 'Thing', metadata: { name: 'a', namespace: 'ns' } }, verb: 'PATCH' as const }] }

const Host = () => {
  const [data, setData] = useState(() => widgetData({ ...server }))
  return <><Form resourcesRefs={REFS} uid='u' widgetData={data} /><button onClick={() => { setData(widgetData({ ...server })) }} type='button'>Read again</button></>
}
const open = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <WidgetTransportProvider value={signedInTransport}><MemoryRouter><App><Host /></App></MemoryRouter></WidgetTransportProvider>
  </QueryClientProvider>
)

const input = (id: string) => document.querySelector(`input[id$="__${id}"]`) as HTMLInputElement
const type = (id: string, value: string) => { fireEvent.change(input(id), { target: { value } }) }
// Waited through `waitFor`, never inside `act`: there React holds every render back until the wait ends, so the loading state of
// the write would never be drawn and a form that drops its fields while loading would pass.
const settle = async () => {
  const from = Date.now()
  await waitFor(() => { expect(Date.now() - from).toBeGreaterThan(80) })
}
const buttonNamed = (text: string) => [...document.querySelectorAll('button')].find((node) => node.textContent?.trim() === text) as HTMLElement
const dialog = async () => {
  await waitFor(() => { expect(document.querySelector('.ant-modal-confirm-btns')).toBeTruthy() })
  const [cancel, confirm] = [...document.querySelectorAll<HTMLElement>('.ant-modal-confirm-btns button')].slice(-2)
  return { cancel, confirm }
}
const closed = () => waitFor(() => { expect(document.querySelector('.ant-modal-confirm-btns')).toBeNull() }, { timeout: 3000 })
const press = () => { fireEvent.submit(document.querySelector('form') as HTMLFormElement) }
const answer = async (which: 'cancel' | 'confirm') => {
  press()
  const buttons = await dialog()
  fireEvent.click(buttons[which])
  await closed()
  await settle()
}
// Each new read differs from the last (somebody else changes a field the person did not), so the widget's answer really is new.
let reads = 0
const readAgain = async () => {
  reads += 1
  server.owner = `${server.owner.split(' ')[0]} ${reads}`
  fireEvent.click(buttonNamed('Read again'))
  await settle()
}
const WRITE = [{ op: 'test', path: '/spec/title', value: 'Alpha' }, { op: 'add', path: '/spec/title', value: 'Bravo' }]

describe('a submit that did not go through', () => {
  it('cancelled twice: nothing written, every entry stays, and the confirmed press writes once', async () => {
    open()
    type('title', 'Bravo')
    await answer('cancel')
    await readAgain()
    await answer('cancel')
    await readAgain()
    expect(writes).toEqual([])
    expect(input('title').value).toBe('Bravo')
    await answer('confirm')
    expect(writes).toEqual([WRITE])
  })

  it.each([403, 409, 422, 'network'] as const)('refused (%s): the entry stays and the next press writes once, what the person sees', async (status) => {
    open()
    type('title', 'Bravo')
    refusal = status
    await answer('confirm')
    await readAgain()
    expect(input('title').value).toBe('Bravo')
    writes = []
    refusal = null
    await answer('confirm')
    expect(writes).toEqual([WRITE])
    expect(server).toEqual({ owner: expect.stringContaining('ada') as string, title: 'Bravo' })
  })

  it('somebody else changed the SAME field meanwhile: nothing is overwritten, and the form says so', async () => {
    open()
    type('title', 'Bravo')
    await answer('cancel')
    server.title = 'Theirs'
    await readAgain()
    await answer('confirm')
    expect(writes).toEqual([WRITE])
    expect(server.title).toBe('Theirs')
    expect(input('title').value).toBe('Bravo')
    await waitFor(() => { expect(document.body.textContent).toContain('Theirs') })
  })

  it('somebody else changed ANOTHER field meanwhile: only what the person changed is written', async () => {
    open()
    type('title', 'Bravo')
    await answer('cancel')
    server.owner = 'grace'
    await readAgain()
    const theirs = server.owner
    await answer('confirm')
    expect(writes).toEqual([WRITE])
    expect(server).toEqual({ owner: theirs, title: 'Bravo' })
  })

  it('while the write is on its way a second press is not possible: the form stays on screen, its button busy and its fields disabled', async () => {
    open()
    type('title', 'Bravo')
    release = () => undefined
    press()
    press()
    fireEvent.click((await dialog()).confirm)
    await waitFor(() => { expect(writes).toHaveLength(1) })
    press()
    const form = document.querySelector('form') as HTMLFormElement
    expect(form.closest<HTMLElement>('[data-inside-drawer]')?.style.display).toBe('')
    // The action bar stands under the <form> element and its buttons belong to it by the `form` attribute.
    const submit = document.querySelector(`button[type="submit"][form="${form.id}"]`) as HTMLButtonElement
    expect(submit.classList.contains('ant-btn-loading')).toBe(true)
    expect([...form.querySelectorAll('input')].every((input) => input.disabled)).toBe(true)
    release()
    await closed()
    await settle()
    expect(writes).toHaveLength(1)
  })

  it('a secret stays in its field only while the save has not gone through: never stored or logged, empty after success', async () => {
    const logs = (['debug', 'error', 'info', 'log', 'warn'] as const).map((level) => vi.spyOn(console, level))
    const kept = () => JSON.stringify([{ ...localStorage }, { ...sessionStorage }, logs.flatMap((spy) => spy.mock.calls.map((call) => call.map(String)))])
    open()
    type('apiToken', 'TYPED-secret-9')
    await answer('cancel')
    await readAgain()
    expect(input('apiToken').value).toBe('TYPED-secret-9')
    refusal = 403
    await answer('confirm')
    expect(input('apiToken').value).toBe('TYPED-secret-9')
    expect(kept()).not.toContain('TYPED-secret-9')
    refusal = null
    await answer('confirm')
    await readAgain()
    expect(kept()).not.toContain('TYPED-secret-9')
    expect(input('apiToken').value).toBe('')
  })
})
