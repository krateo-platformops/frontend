// @vitest-environment jsdom
/**
 * A public form's submit button says it cannot be used BEFORE anything is typed: its post path is not on the install's allowlist,
 * or (`submitNeedsSource`) its service's read-only address clearly fails (404, a 5xx, no answer). A busy service (429) or a read
 * still loading leave the button usable. The reason is written under the button.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FragmentExtrasProvider } from '../../context/PageRootContext'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { type WidgetTransport, WidgetTransportProvider } from '../../transport/widgetTransport'

import { CONFIRM_FORM, INTAKE } from './checkPostFixtures'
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
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { PUBLIC_POST_PATHS: INTAKE } } }) }))

// The app registers the icon packs at startup (App.tsx); a Result's `icon` names one of them.
library.add(fas)

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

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

const LINK = { s: 'SUB-123', t: 'TOK-456' }
const CONFIRM: FormWidgetData = { ...CONFIRM_FORM, fieldChecks: undefined, initialValues: { username: 'jane-doe' } }
const SOURCE = `${INTAKE}config`
const label = 'Confirm and send request'
const button = () => screen.getByText(label).closest('button') as HTMLButtonElement
/** The reason sits in the tooltip of the wrapper a disabled button gets (ReasonNote): open it the way a keyboard does, then read it. */
const reasonWrapper = () => button().closest('[tabindex="0"]')
const said = async (text: string) => {
  const wrapper = reasonWrapper()
  expect(wrapper).not.toBeNull()
  fireEvent.focus(wrapper as HTMLElement)
  await screen.findByText(text)
}
const CANNOT = 'This form can’t be sent from this page. Ask whoever maintains it.'
const UNREACHABLE = 'The service this form sends to isn’t answering. Try again later, or ask whoever maintains this page.'
const needing: FormWidgetData = { ...CONFIRM, publicSource: { path: SOURCE }, submitNeedsSource: true }

/** The service's address answers `status`; everything else is the intake's own, answered 200. */
const sourceAnswers = (status: number) => fetchMock.mockImplementation((url: string) => Promise.resolve(new Response(url === SOURCE ? '{}' : null, { status: url === SOURCE ? status : 200 })))

describe('the submit button says so from the start', () => {
  it('the post path is not on the allowlist: disabled, with the reason, and nothing is requested', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined)
    renderForm(CONFIRM, { extras: LINK, transport: anonymous(['/elsewhere/']) })
    expect(button().disabled).toBe(true)
    await said(CANNOT)
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('only a field check\'s path is refused (the submit path is admitted): the form can still be sent, so Submit is usable', () => {
    renderForm({ ...CONFIRM_FORM, initialValues: { username: 'jane-doe' } }, { extras: LINK, transport: anonymous([`${INTAKE}confirmations`]) })
    expect(button().disabled).toBe(false)
    expect(reasonWrapper()).toBeNull()
  })

  it('the path is admitted: enabled, nothing said', () => {
    renderForm(CONFIRM, { extras: LINK })
    expect(button().disabled).toBe(false)
    expect(reasonWrapper()).toBeNull()
  })

  it.each([[404], [500], [503]])('a form that needs its service: a %i disables it, with the reason', async (status) => {
    sourceAnswers(status)
    renderForm(needing, { extras: LINK })
    await waitFor(() => { expect(button().disabled).toBe(true) })
    await said(UNREACHABLE)
  })

  it('a down service offers Try again beside the greyed Submit; pressing it reads the service a second time, and an answer enables Submit', async () => {
    let up = false
    fetchMock.mockImplementation((url: string) => Promise.resolve(new Response(url === SOURCE ? '{}' : null, { status: url === SOURCE && !up ? 503 : 200 })))
    renderForm(needing, { extras: LINK })
    await waitFor(() => { expect(button().disabled).toBe(true) })
    const reads = () => fetchMock.mock.calls.filter(([url]) => url === SOURCE).length
    const before = reads()
    up = true
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }))
    await waitFor(() => { expect(reads()).toBe(before + 1) })
    await waitFor(() => { expect(button().disabled).toBe(false) })
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
  })

  it('no answer at all disables it too', async () => {
    fetchMock.mockImplementation(() => Promise.reject(new TypeError('Failed to fetch')))
    renderForm(needing, { extras: LINK })
    await waitFor(() => { expect(button().disabled).toBe(true) })
    await said(UNREACHABLE)
  })

  it('COUNTER-CASE: a busy service (429) does not disable it', async () => {
    sourceAnswers(429)
    renderForm(needing, { extras: LINK })
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith(SOURCE, expect.anything()) })
    await new Promise((resolve) => { setTimeout(resolve, 30) })
    expect(button().disabled).toBe(false)
    expect(reasonWrapper()).toBeNull()
  })

  it('COUNTER-CASE: while the read is loading it is usable, and a 200 keeps it so', async () => {
    sourceAnswers(200)
    renderForm(needing, { extras: LINK })
    expect(button().disabled).toBe(false)
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledWith(SOURCE, expect.anything()) })
    await new Promise((resolve) => { setTimeout(resolve, 30) })
    expect(button().disabled).toBe(false)
  })

  it('COUNTER-CASE: without `submitNeedsSource` a failing service changes nothing and is not even read', async () => {
    sourceAnswers(500)
    renderForm({ ...CONFIRM, publicSource: { path: SOURCE } }, { extras: LINK })
    await new Promise((resolve) => { setTimeout(resolve, 30) })
    expect(fetchMock).not.toHaveBeenCalledWith(SOURCE, expect.anything())
    expect(button().disabled).toBe(false)
  })
})
