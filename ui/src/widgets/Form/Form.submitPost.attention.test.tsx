// @vitest-environment jsdom
/**
 * The public request-access page (checkPostFixtures.ts REQUEST_FORM, the portal's form.request-access)
 * under the per-field error work: a failed submit shows ONE failure message (the page's own Alert,
 * never also the Form's inline "Server response" alert), and the field-error status in the action
 * bar works on an anonymous page with no portal chrome and no signed-in context.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FragmentExtrasProvider } from '../../context/PageRootContext'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { type WidgetTransport, WidgetTransportProvider } from '../../transport/widgetTransport'

import { INTAKE, REQUEST_FORM } from './checkPostFixtures'
import Form, { type FormWidgetData } from './Form'

const spies = vi.hoisted(() => ({
  handleAction: { calls: 0 },
  navigate: [] as string[],
  notified: [] as unknown[],
}))

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => { spies.handleAction.calls += 1; return Promise.resolve() }, isActionLoading: false }),
}))
vi.mock('antd/es/app/useApp', () => {
  const record = (...args: unknown[]) => { spies.notified.push(args) }
  return { default: () => ({ message: {}, modal: {}, notification: { error: record, info: record, success: record, warning: record } }) }
})
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => (to: string) => { spies.navigate.push(to) } }))
// The signed-in transport, for the "no token on a signed-in page either" case: a synthetic token.
vi.mock('../../utils/getAccessToken', () => ({
  getAccessToken: () => 'SYNTHETIC-TOKEN',
  invalidateAccessTokenCache: () => undefined,
  onAccessTokenInvalidated: () => () => undefined,
}))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { PUBLIC_POST_PATHS: INTAKE } } }) }))

// The app registers the icon packs at startup (App.tsx); a Result's `icon` names one of them.
library.add(fas)

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const reply = (status: number, body?: unknown, headers: Record<string, string> = {}) =>
  fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { headers: { 'Content-Type': 'application/json', ...headers }, status })))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  spies.handleAction.calls = 0
  spies.navigate = []
  spies.notified = []
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

const anonymous = (allowlist = [INTAKE]) => createAnonymousTransport({ postAllowlist: allowlist })

const renderForm = (widgetData: FormWidgetData, { extras = {}, transport = anonymous() }: { extras?: Record<string, string>; transport?: WidgetTransport } = {}) => render(
  <WidgetTransportProvider value={transport}>
    <FragmentExtrasProvider value={extras}>
      <Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData} />
    </FragmentExtrasProvider>
  </WidgetTransportProvider>,
)

const REQUEST: FormWidgetData = {
  ...REQUEST_FORM,
  initialValues: { company: 'Example Corp', consentProcessing: true, country: 'IT', email: 'jane@example.com', firstName: 'Jane', lastName: 'Doe', useCase: 'Try it.' },
}

const submit = () => { fireEvent.click(screen.getByText('Request access', { selector: 'button *, button' })) }
const alerts = (container: HTMLElement) => [...container.querySelectorAll('[role="alert"]')]
const status = (container: HTMLElement) => container.querySelector('[data-form-attention]') as HTMLElement

describe('a failed submit of the public request page shows one failure message', () => {
  it.each([
    ['429', () => reply(429, undefined), 'Too many requests'],
    ['429 with Retry-After', () => reply(429, undefined, { 'Retry-After': '30' }), 'Too many requests'],
    ['a 503', () => reply(503, { error: 'unavailable' }), "We couldn't send your request"],
    ['a 500', () => reply(500, { error: 'boom' }), "We couldn't send your request"],
    ['a network error', () => fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch')), "We couldn't send your request"],
    ['a 400 naming no field of the form', () => reply(400, { error: 'invalid', fields: ['nonsense'] }), 'Check this field.'],
  ])('%s: the page\'s own Alert, once, and not the Form\'s inline server-response alert', async (_name, arrange, title) => {
    arrange()
    const { container } = renderForm(REQUEST)
    submit()
    await screen.findByText(title)
    expect(alerts(container)).toHaveLength(1)
    expect(container.querySelectorAll('.ant-alert')).toHaveLength(1)
    expect(container.querySelector('[data-form-failure]')).toBeNull()
    expect(container.textContent).not.toContain('Server response')
    expect(container.textContent).not.toContain('Your values are kept.')
    expect(status(container).textContent).toBe('')
    expect(spies.handleAction.calls).toBe(0)
    expect(spies.notified).toEqual([])
  })
})

describe('the field-error status on the anonymous request page', () => {
  it('a 400 naming two fields: the count, their names and a link that focuses the first, with no portal context', async () => {
    reply(400, { error: 'invalid', fields: ['email', 'company'] })
    const { container } = renderForm(REQUEST)
    submit()
    await waitFor(() => { expect(status(container).textContent).toContain('2 fields need attention') })
    expect(status(container).textContent).toContain('Email, Company')
    expect(alerts(container).filter((each) => !each.closest('.ant-form-item'))).toHaveLength(0)
    fireEvent.click(within(status(container)).getByText('Go to next'))
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__email$/) })
    fireEvent.click(within(status(container)).getByText('Go to next'))
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__company$/) })
  })

  it('one bad field: "1 field needs attention" and "Go to it"; fixing the field clears the status', async () => {
    reply(400, { error: 'invalid', fields: ['email'] })
    const { container } = renderForm(REQUEST)
    submit()
    await waitFor(() => { expect(status(container).textContent).toContain('1 field needs attention') })
    expect(within(status(container)).getByText('Go to it')).toBeTruthy()
    fireEvent.change(container.querySelector('[id$="__email"]') as HTMLInputElement, { target: { value: 'jane@example.org' } })
    await waitFor(() => { expect(status(container).textContent).toBe('') })
  })

  it('an empty submit: every required field is counted, the first three named, and the first has focus', async () => {
    const { container } = renderForm({ ...REQUEST_FORM })
    submit()
    await waitFor(() => { expect(status(container).textContent).toContain('7 fields need attention') })
    expect(status(container).textContent).toContain('First name, Last name, Email +4')
    expect(fetchMock).not.toHaveBeenCalled()
    await waitFor(() => { expect(document.activeElement?.id).toMatch(/__firstName$/) })
    expect(container.querySelectorAll('nav [data-section-error]').length).toBe(0)
  })
})

describe('a server 400 on a form with sections (submitPost)', () => {
  const SECTIONED: FormWidgetData = {
    initialValues: { image: 'nginx', networking: { hostname: 'a' }, replicas: 1, storage: { size: '1Gi' } },
    stringSchema: JSON.stringify({
      properties: {
        image: { title: 'Image', type: 'string' },
        networking: { properties: { hostname: { title: 'Hostname', type: 'string' } }, title: 'Networking', type: 'object' },
        replicas: { title: 'Replicas', type: 'integer' },
        storage: { properties: { size: { title: 'Size', type: 'string' } }, title: 'Storage', type: 'object' },
      },
      type: 'object',
    }),
    submitPost: {
      path: `${INTAKE}requests`,
      responses: [{ fieldErrors: { fieldMessages: { 'networking.hostname': 'Enter a valid hostname.', 'storage.size': 'Enter a size.' }, message: 'Check this field.', namesFrom: 'fields' }, when: { status: [400] } }],
    },
  }

  it('counts the fields in the action bar and puts a badge on each section holding one', async () => {
    reply(400, { error: 'invalid', fields: ['networking.hostname', 'storage.size'] })
    const { container } = renderForm(SECTIONED)
    fireEvent.click(screen.getByText('Submit', { selector: 'button *, button' }))
    await waitFor(() => { expect(status(container).textContent).toContain('2 fields need attention') })
    const badges = [...document.querySelectorAll('nav [data-section-error]')]
    expect(badges.map((badge) => badge.closest('button')?.firstElementChild?.textContent)).toEqual(['Networking', 'Storage'])
    expect(badges.map((badge) => badge.textContent)).toEqual(['1 error', '1 error'])
  })
})
