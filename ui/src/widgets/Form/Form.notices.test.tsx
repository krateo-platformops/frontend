// @vitest-environment jsdom
/**
 * Form notices (`footerNotice`, a notice's `code` and `checklist`) and a Result's `reopen` action.
 */
import { library } from '@fortawesome/fontawesome-svg-core'
import { fas } from '@fortawesome/free-solid-svg-icons'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { Form as AntForm } from 'antd'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { FragmentExtrasProvider } from '../../context/PageRootContext'
import { createAnonymousTransport } from '../../public/anonymousTransport'
import { type WidgetTransport, WidgetTransportProvider } from '../../transport/widgetTransport'
import { toDataAddress } from '../FileInput/dataAddress'
import FileInput from '../FileInput/FileInput'

import { INTAKE } from './checkPostFixtures'
import Form, { type FormWidgetData } from './Form'
import { useSubmitPost } from './useSubmitPost'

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

const base: FormWidgetData = {
  schema: { properties: { email: { title: 'Email', type: 'string' } }, type: 'object' },
  submitPost: {
    path: `${INTAKE}requests`,
    responses: [{ result: { extra: [{ kind: 'reopen', label: 'Use a different email' }], status: 'success', title: 'Check your inbox' }, when: { status: [202] } }],
  },
}

describe('Form: footerNotice', () => {
  it('says its text under the action bar, and only when the CR gives one', () => {
    const { unmount } = renderForm({ ...base, footerNotice: 'We never share your email.' })
    expect(document.querySelector('[data-form-footer-notice]')?.textContent).toBe('We never share your email.')
    unmount()
    renderForm(base)
    expect(document.querySelector('[data-form-footer-notice]')).toBeNull()
  })
})

describe('Form: a notice\'s code and checklist', () => {
  it('draws the command verbatim with a copy button, and the steps marked done or to do', () => {
    renderForm({ ...base, notices: [{ checklist: [{ done: true, text: 'Install the agent' }, { text: 'Run the command' }], code: 'krateo register --name <x>', title: 'Register the cluster' }] })
    expect(document.querySelector('[data-form-notice-code] pre')?.textContent).toBe('krateo register --name <x>')
    expect(screen.getByRole('button', { name: 'Copy this block' })).toBeTruthy()
    const steps = [...document.querySelectorAll('[data-form-notice-checklist] li')].map((li) => li.textContent)
    expect(steps).toEqual(['Done:Install the agent', 'To do:Run the command'])
  })

  it('draws translatable paragraphs under the title', () => {
    renderForm({ ...base, notices: [{ paragraphs: [{ text: 'First step.' }, { text: 'Second step.' }], title: 'Heads up' }] })
    expect(screen.getByText('First step.')).toBeTruthy()
    expect(screen.getByText('Second step.')).toBeTruthy()
  })

  it('CONTROL: a notice with neither draws neither', () => {
    renderForm({ ...base, notices: [{ title: 'Heads up' }] })
    expect(document.querySelector('[data-form-notice-code]')).toBeNull()
    expect(document.querySelector('[data-form-notice-checklist]')).toBeNull()
  })
})

describe('Form: a result\'s reopen action', () => {
  it('brings the form back with what was entered', async () => {
    reply(202, {})
    renderForm({ ...base, initialValues: { email: 'a@example.com' } })
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'typed@example.com' } })
    fireEvent.click(screen.getByRole('button', { name: /submit|send/i }))
    await waitFor(() => { expect(screen.getByText('Check your inbox')).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Use a different email' }))
    await waitFor(() => { expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('typed@example.com') })
    expect(screen.queryByText('Check your inbox')).toBeNull()
  })
})

describe('Form: a result\'s reopen action with `clear`', () => {
  const withTick: FormWidgetData = {
    checkboxes: [{ name: 'agreed' }],
    schema: { properties: { agreed: { title: 'I have read it', type: 'boolean' }, email: { title: 'Email', type: 'string' } }, type: 'object' },
    submitPost: { path: `${INTAKE}requests`, responses: [{ result: { extra: [{ kind: 'reopen', label: 'Use a different email' }], status: 'success', title: 'Check your inbox' }, when: { status: [202] } }] },
  }
  const clearing: FormWidgetData = { ...withTick, submitPost: { ...withTick.submitPost, responses: [{ result: { extra: [{ clear: true, kind: 'reopen', label: 'Use a different email' }], status: 'success', title: 'Check your inbox' }, when: { status: [202] } }] } } as FormWidgetData
  const sendAndReopen = async (widgetData: FormWidgetData) => {
    reply(202, {})
    renderForm(widgetData)
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'typed@example.com' } })
    fireEvent.click(screen.getByRole('checkbox', { name: 'I have read it' }))
    fireEvent.click(screen.getByRole('button', { name: /submit|send/i }))
    await waitFor(() => { expect(screen.getByText('Check your inbox')).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Use a different email' }))
    await waitFor(() => { expect(screen.queryByText('Check your inbox')).toBeNull() })
  }

  it('without the field, the typed value and the tick are kept, as the action has always done', async () => {
    await sendAndReopen(withTick)
    expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('typed@example.com')
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'I have read it' }).checked).toBe(true)
  })

  it('with `clear`, the form comes back empty and unticked', async () => {
    await sendAndReopen(clearing)
    expect(screen.getByLabelText<HTMLInputElement>('Email').value).toBe('')
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'I have read it' }).checked).toBe(false)
  })

  const fileScene = (clear: boolean) => {
    const address = toDataAddress('image/png', Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 64, 0, 0, 0, 64, 8, 6, 0, 0, 0]))
    const Harness = () => {
      const [form] = AntForm.useForm()
      const { reopen } = useSubmitPost(form, () => undefined, undefined)
      return (
        <AntForm form={form} initialValues={{ logo: '' }}>
          <FileInput resourcesRefs={{ items: [] }} uid='f' widgetData={{ accept: ['image/png'], name: 'logo' }} />
          <button onClick={() => { form.setFieldValue('logo', address) }} type='button'>hold file</button>
          <button onClick={() => { reopen(clear) }} type='button'>reopen</button>
          <output data-testid='held'>{String(AntForm.useWatch('logo', form) ?? '')}</output>
        </AntForm>
      )
    }
    render(<WidgetTransportProvider value={anonymous()}><Harness /></WidgetTransportProvider>)
    fireEvent.click(screen.getByRole('button', { name: 'hold file' }))
    return address
  }

  it('a file field is cleared too', async () => {
    const address = fileScene(true)
    await waitFor(() => { expect(screen.getByTestId('held').textContent).toBe(address) })
    fireEvent.click(screen.getByRole('button', { name: 'reopen' }))
    await waitFor(() => { expect(screen.getByTestId('held').textContent).toBe('') })
  })

  it('a file field is kept without the field', async () => {
    const address = fileScene(false)
    await waitFor(() => { expect(screen.getByTestId('held').textContent).toBe(address) })
    fireEvent.click(screen.getByRole('button', { name: 'reopen' }))
    expect(screen.getByTestId('held').textContent).toBe(address)
  })
})
