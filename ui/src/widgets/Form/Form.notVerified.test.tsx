// @vitest-environment jsdom
/**
 * A write that needs a verification which is cancelled, or has run out by the time it is used: the name and the list the person
 * entered stay, also when the form is read again, and afterwards exactly ONE write is accepted, with what is on screen.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetGatedActionsCache } from '../../stepup/gatedActionsRead'
import { clearStepUpCredentials, holdCredential } from '../../stepup/stepUpCredential'
import { signIn } from '../../stepup/testSupport'
import { type WidgetTransport, WidgetTransportProvider } from '../../transport/widgetTransport'

import Form, { type FormWidgetData } from './Form'

/** What the person does at each verification dialog: cancel it, verify, or verify so late that it has run out. */
let answers: ('cancel' | 'late' | 'verify')[] = []
let asked = 0

vi.mock('../../stepup/verifyConfirm', () => ({
  runVerifyingConfirm: () => {
    const answer = answers.shift() ?? 'cancel'
    asked += 1
    if (answer === 'cancel') { return Promise.resolve(false) }
    holdCredential({ acr: 'gold', expiresAt: Date.now() + (answer === 'late' ? -1000 : 15 * 60_000), token: answer === 'late' ? 'old-token' : 'step-up-token', username: 'admin@example.com' })
    return Promise.resolve(true)
  },
}))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn', SNOWPLOW_API_BASE_URL: 'http://sp' } } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ menuRoutes: [], registerRoutes: vi.fn(), updateMenuRoutes: vi.fn() }) }))
vi.mock('../../utils/jq-expression', async (original) => ({
  ...await original<object>(),
  useResolveJqExpression: () => (_expression: string, values: { json?: object }) => Promise.resolve(values.json),
}))
vi.mock('antd/es/app/useApp', () => ({
  default: () => ({
    message: { destroy: vi.fn(), loading: vi.fn() },
    modal: {
      confirm: (props: { onOk?: () => void }) => {
        queueMicrotask(() => { props.onOk?.() })
        return { destroy: vi.fn(), update: vi.fn() }
      },
    },
    notification: { destroy: vi.fn(), error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() },
  }),
}))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', { value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }), writable: true })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})

/** The writes the platform accepted, and what each held. */
let accepted: unknown[] = []
/** The platform answers a little later, so the form draws its loading state, and takes a write only with a verification that holds. */
const platform = async (_url: string, init?: RequestInit) => {
  if (init?.method !== 'POST') { return new Response(JSON.stringify({ data: {} }), { status: 200 }) }
  await new Promise<void>((resolve) => { setTimeout(resolve, 20) })
  if ((init.headers as Record<string, string>).Authorization !== 'Bearer step-up-token') {
    return new Response(JSON.stringify({ message: 'denied: krateo:step-up-required acr=gold capability=things.create; Creating a thing' }), { status: 403 })
  }
  accepted.push(JSON.parse(init.body as string))
  return new Response('{}', { status: 201 })
}

beforeEach(() => {
  accepted = []
  answers = []
  asked = 0
  localStorage.clear()
  resetGatedActionsCache()
  clearStepUpCredentials()
  signIn('admin@example.com')
  vi.stubGlobal('fetch', vi.fn(platform))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const widgetData = (read: number): FormWidgetData => ({
  // eslint-disable-next-line no-template-curly-in-string -- a jq expression, as a chart writes it
  actions: { rest: [{ headers: [], id: 'submit', loading: { display: true }, payloadToOverride: [{ name: 'spec', value: '${ .json }' }], resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { members: ['ann'], note: `read ${read}` },
  schema: { properties: { members: { items: { enum: ['ann', 'ben'], type: 'string' }, title: 'Members', type: 'array' }, name: { title: 'Name', type: 'string' }, note: { title: 'Note', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
})
const refs = { items: [{ allowed: true, id: 'ref', path: '/call?resource=things&apiVersion=example.com%2Fv1&name=orders&namespace=team-a', payload: {}, verb: 'POST' as const }] }
const transport = { fetch: (...args: Parameters<typeof fetch>) => fetch(...args), session: { getAccessToken: () => 'session-token', subscribeSse: () => () => undefined }, writes: true } as unknown as WidgetTransport

const Host = () => {
  const [read, setRead] = useState(1)
  return <><Form resourcesRefs={refs} uid='u' widgetData={widgetData(read)} /><button onClick={() => { setRead((count) => count + 1) }} type='button'>Read again</button></>
}
const mount = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter><WidgetTransportProvider value={transport}><Host /></WidgetTransportProvider></MemoryRouter>
  </QueryClientProvider>
)
const input = (id: string) => document.querySelector(`input[id$="__${id}"]`) as HTMLInputElement
const members = () => [...input('members').closest('.ant-select')!.querySelectorAll('.ant-select-selection-item-content')].map((node) => node.textContent)
// Waited through `waitFor`, never inside `act`: there React holds every render back until the wait ends, so the loading state of
// the write would never be drawn and a form that drops its fields while loading would pass.
const settle = async () => {
  const from = Date.now()
  await waitFor(() => { expect(Date.now() - from).toBeGreaterThan(150) })
}
const enter = async () => {
  fireEvent.change(input('name'), { target: { value: 'orders' } })
  fireEvent.mouseDown(input('members').closest('.ant-select') as HTMLElement)
  fireEvent.click(await waitFor(() => document.querySelector('.ant-select-item-option[title="ben"]') as HTMLElement))
  expect(members()).toEqual(['ann', 'ben'])
}
const press = async () => {
  fireEvent.click(screen.getByRole('button', { name: /submit|create/i }))
  await settle()
}
const readAgain = async () => {
  fireEvent.click(screen.getByRole('button', { name: 'Read again' }))
  await settle()
}

describe('a verification that did not go through', () => {
  it.each(['cancel', 'late'] as const)('%s: name and list stay, and afterwards exactly one write is accepted', async (first) => {
    mount()
    await enter()
    answers = [first]
    await press()
    await waitFor(() => { expect(asked).toBe(1) })
    await settle()
    expect(accepted).toEqual([])
    await readAgain()
    expect(input('name').value).toBe('orders')
    expect(members()).toEqual(['ann', 'ben'])
    answers = ['verify']
    await press()
    await waitFor(() => { expect(accepted).toHaveLength(1) })
    await settle()
    expect(accepted).toHaveLength(1)
    expect(accepted[0]).toMatchObject({ spec: { members: ['ann', 'ben'], name: 'orders' } })
  })
})
