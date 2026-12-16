// @vitest-environment jsdom
/**
 * A schema Form's password field takes `generate` and `confirm` from `fieldInputs`, as the Input widget does
 * (Input/passwordFields.tsx): a Generate button, and a second field that must match. What is typed in the second
 * is never a value of the form, so it is not submitted. A closed choice's option can carry a `warning`
 * (`optionLabels`), said under the field while that option is chosen.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { createAnonymousTransport } from '../../public/anonymousTransport'
import { WidgetTransportProvider } from '../../transport/widgetTransport'

import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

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
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  localStorage.clear()
})

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const STRING_SCHEMA = JSON.stringify({
  type: 'object',
  required: ['email', 'password'],
  properties: {
    email: { type: 'string', title: 'Email' },
    password: { type: 'string', title: 'Password', format: 'password' },
    role: { type: 'string', title: 'Role', enum: ['viewer', 'admin'] },
  },
})
/* eslint-enable sort-keys/sort-keys-fix */

const POST = { path: '/intake/requests', responses: [{ result: { status: 'info' as const, title: 'Check your inbox' }, when: { status: [202] } }] }

const base = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({ requiredMark: 'optional', stringSchema: STRING_SCHEMA, submitPost: POST, ...extra })

const renderForm = (widgetData: FormWidgetData) => render(
  <WidgetTransportProvider value={createAnonymousTransport({ postAllowlist: ['/intake/'] })}>
    <Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData} />
  </WidgetTransportProvider>,
)

const itemOf = (container: HTMLElement, label: string) =>
  [...container.querySelectorAll('.ant-form-item')].find((each) => each.querySelector('label')?.textContent?.startsWith(label)) as HTMLElement

const fetchMock = vi.fn<(url: string, init: RequestInit) => Promise<Response>>()

const submit = async () => {
  await act(async () => {
    fireEvent.click(screen.getByText('Submit'))
    await Promise.resolve()
  })
}

describe('a password field given generate and confirm', () => {
  const withPassword = (entry: Record<string, unknown>) => base({ fieldInputs: [{ name: 'password', ...entry }] as never })

  it('has a second field only when asked, and neither button nor second field otherwise', () => {
    const plain = renderForm(base())
    expect(screen.queryByText('Generate')).toBeNull()
    expect(plain.container.querySelectorAll('input[type=password]')).toHaveLength(1)
    cleanup()
    const asked = renderForm(withPassword({ confirm: true, generate: true }))
    expect(screen.getByText('Generate')).toBeTruthy()
    expect(asked.container.querySelectorAll('input[type=password]')).toHaveLength(2)
  })

  it('applies to a secret field and to nothing else', () => {
    const { container } = renderForm(base({ fieldInputs: [{ confirm: true, generate: true, name: 'email' }, { generate: true, name: 'role' }] as never }))
    expect(screen.queryByText('Generate')).toBeNull()
    expect(container.querySelectorAll('input[type=password]')).toHaveLength(1)
  })

  it('refuses a mismatch, and posts the password without the second field once they match', async () => {
    vi.stubGlobal('fetch', fetchMock)
    fetchMock.mockReset()
    fetchMock.mockImplementation(() => Promise.resolve(new Response('{}', { status: 202 })))
    const { container } = renderForm(withPassword({ confirm: true }))
    const [first, second] = [...container.querySelectorAll<HTMLInputElement>('input[type=password]')]
    fireEvent.change(container.querySelector('input:not([type=password])')!, { target: { value: 'jane@example.com' } })
    fireEvent.change(first, { target: { value: 'correct-horse-battery' } })
    fireEvent.change(second, { target: { value: 'something-else' } })
    await submit()
    expect(await screen.findByText('The two passwords do not match.', {}, { timeout: 30_000 })).toBeTruthy()
    expect(fetchMock).not.toHaveBeenCalled()
    fireEvent.change(second, { target: { value: 'correct-horse-battery' } })
    await submit()
    await waitFor(() => { expect(fetchMock).toHaveBeenCalledTimes(1) }, { timeout: 30_000 })
    const body = fetchMock.mock.calls[0][1].body as string
    expect(body).toContain('correct-horse-battery')
    expect(body.match(/correct-horse-battery/g)).toHaveLength(1)
    expect(JSON.parse(body)).toEqual({ email: 'jane@example.com', password: 'correct-horse-battery' })
  })

  it('Reset (Discard changes) empties both fields together, never one', async () => {
    const { container } = renderForm({ ...withPassword({ confirm: true }), unsavedChangesBar: true })
    const [first, second] = [...container.querySelectorAll<HTMLInputElement>('input[type=password]')]
    fireEvent.change(first, { target: { value: 'correct-horse-battery' } })
    fireEvent.change(second, { target: { value: 'correct-horse-battery' } })
    expect(first.value).toBe('correct-horse-battery')
    fireEvent.click(await screen.findByRole('button', { name: 'Discard changes' }))
    const now = () => [...container.querySelectorAll<HTMLInputElement>('input[type=password]')].map((each) => each.value)
    await waitFor(() => { expect(now()).toEqual(['', '']) })
    expect(screen.queryByText('The two passwords do not match.')).toBeNull()
  })

  it('Generate fills both fields with a 20-character password from the crypto source and shows it', () => {
    const random = vi.spyOn(crypto, 'getRandomValues')
    const { container } = renderForm(withPassword({ confirm: true, generate: true }))
    fireEvent.click(screen.getByText('Generate'))
    expect(random).toHaveBeenCalled()
    const inputs = [...container.querySelectorAll<HTMLInputElement>('.ant-input-password input')]
    expect(inputs).toHaveLength(2)
    expect(inputs[0].value).toHaveLength(20)
    expect(inputs[1].value).toBe(inputs[0].value)
    expect(inputs[0].type).toBe('text')
    random.mockRestore()
  })
})

describe('optionLabels: a warning that belongs to one choice', () => {
  const labelled = base({
    fieldInputs: undefined,
    optionLabels: [{ name: 'role', options: [{ label: 'Viewer', value: 'viewer' }, { label: 'Administrator', value: 'admin', warning: 'An administrator can change everything.' }] }] as never,
  })

  it('is said under the Select while that option is chosen, and not before or after', async () => {
    const { container } = renderForm(labelled)
    expect(screen.queryByText('An administrator can change everything.')).toBeNull()
    const select = itemOf(container, 'Role').querySelector('.ant-select-content-has-value, .ant-select')!
    fireEvent.mouseDown(select.querySelector('input')!)
    fireEvent.click(await screen.findByText('Administrator'))
    expect(await screen.findByText('An administrator can change everything.')).toBeTruthy()
    fireEvent.mouseDown(select.querySelector('input')!)
    fireEvent.click(await screen.findByText('Viewer'))
    await waitFor(() => { expect(screen.queryByText('An administrator can change everything.')).toBeNull() })
  })

  it('leaves a Select with no warning on any option the plain Select', () => {
    const { container } = renderForm(base({ optionLabels: [{ name: 'role', options: [{ label: 'Viewer', value: 'viewer' }] }] as never }))
    expect(container.querySelector('[class*=optionWarning]')).toBeNull()
  })
})
