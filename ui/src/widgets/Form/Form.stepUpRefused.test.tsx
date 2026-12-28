// @vitest-environment jsdom
/**
 * The real Form over the real dispatcher: its write is refused for a step-up, the person verifies in the action's own confirm and confirms.
 * What they typed is what is sent, and it is still there if they cancel. Once a create is accepted the form starts again, as every one does.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetGatedActionsCache } from '../../stepup/gatedActionsRead'
import { clearStepUpCredentials, holdCredential } from '../../stepup/stepUpCredential'
import { signIn } from '../../stepup/testSupport'
import { type WidgetTransport, WidgetTransportProvider } from '../../transport/widgetTransport'

import Form, { type FormWidgetData } from './Form'

/** What the person answers to each verification dialog. */
let verifies: boolean[] = []

vi.mock('../../stepup/verifyConfirm', () => ({
  runVerifyingConfirm: () => {
    const yes = verifies.shift() ?? false
    if (yes) { holdCredential({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com' }) }
    return Promise.resolve(yes)
  },
}))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'http://authn', SNOWPLOW_API_BASE_URL: 'http://sp' } } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('../../context/RoutesContext', () => ({ useRoutesContext: () => ({ menuRoutes: [], registerRoutes: vi.fn(), updateMenuRoutes: vi.fn() }) }))
// The one override is read here instead of by /jq: what was typed, as the server would answer it.
vi.mock('../../utils/jq-expression', async (original) => ({
  ...await original<object>(),
  useResolveJqExpression: () => (_expression: string, values: { json?: { who?: string } }) => Promise.resolve(values.json?.who),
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
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({
      addEventListener: noop,
      addListener: noop,
      dispatchEvent: () => false,
      matches: false,
      media: query,
      onchange: null,
      removeEventListener: noop,
      removeListener: noop,
    }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
const sent: string[] = []
/** What each write carried. */
const bodies: unknown[] = []
const answer = (status: number, body: unknown) => Promise.resolve(new Response(JSON.stringify(body), { status }))

beforeEach(() => {
  sent.length = 0
  bodies.length = 0
  verifies = []
  localStorage.clear()
  resetGatedActionsCache()
  clearStepUpCredentials()
  signIn('admin@example.com')
  vi.stubGlobal('fetch', vi.fn((_url: string, init?: RequestInit) => {
    if (init?.method !== 'POST') { return answer(200, { data: {} }) }
    const bearer = (init.headers as Record<string, string>).Authorization
    sent.push(bearer)
    bodies.push(JSON.parse(init.body as string))
    return bearer === 'Bearer step-up-token' ? answer(201, {}) : answer(403, { message: 'denied: krateo:step-up-required acr=gold capability=things.create; Creating a thing' })
  }))
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

// eslint-disable-next-line no-template-curly-in-string -- a jq expression, as a chart writes it
const WHO = '${ .json.who }'
const data: FormWidgetData = {
  actions: { rest: [{ headers: [], id: 'submit', payloadToOverride: [{ name: 'who', value: WHO }], resourceRefId: 'ref', type: 'rest' }] },
  schema: { properties: { who: { title: 'Who', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
}
const transport = { fetch: (...args: Parameters<typeof fetch>) => fetch(...args), session: { getAccessToken: () => 'session-token', subscribeSse: () => () => undefined }, writes: true } as unknown as WidgetTransport
const refs = { items: [{ allowed: true, id: 'ref', path: '/call?resource=things&apiVersion=example.com%2Fv1&name=orders&namespace=team-a', payload: {}, verb: 'POST' as const }] }
const mount = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <MemoryRouter>
      <WidgetTransportProvider value={transport}><Form resourcesRefs={refs} uid='u' widgetData={data} /></WidgetTransportProvider>
    </MemoryRouter>
  </QueryClientProvider>,
)
const who = (container: HTMLElement) => container.querySelector('input[id$="__who"]') as HTMLInputElement
const press = () => { fireEvent.click(screen.getByRole('button', { name: /submit|create/i })) }

describe('a form refused for a step-up', () => {
  it('verifies in place and sends what was typed once with the step-up bearer, then starts again', async () => {
    verifies = [true]
    const { container } = mount()
    fireEvent.change(who(container), { target: { value: 'maria' } })
    press()
    await waitFor(() => { expect(sent).toEqual(['Bearer session-token', 'Bearer step-up-token']) })
    expect(bodies[1]).toMatchObject({ who: 'maria' })
    await waitFor(() => { expect(who(container).value).toBe('') })
  })

  it('cancelled, sends nothing more and keeps what was typed; pressed again, sends once', async () => {
    verifies = [false, true]
    const { container } = mount()
    fireEvent.change(who(container), { target: { value: 'maria' } })
    press()
    await waitFor(() => { expect(verifies).toHaveLength(1) })
    expect(sent).toEqual(['Bearer session-token'])
    expect(who(container).value).toBe('maria')
    press()
    await waitFor(() => { expect(sent).toEqual(['Bearer session-token', 'Bearer step-up-token']) })
    expect(bodies[1]).toMatchObject({ who: 'maria' })
    await waitFor(() => { expect(who(container).value).toBe('') })
  })
})
