// @vitest-environment jsdom
/**
 * A person types into a password field of a form and clears it again. What the form sends, shows in its Review and counts as changed must
 * not hold that field as an empty string: it would overwrite the stored secret with nothing. Typed = replaces; empty or untouched = kept.
 * A normal field emptied on purpose is still sent empty; a lone space is a value; a required secret that is empty is still refused with its
 * own message.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
beforeEach(() => {
  handleAction.mockClear()
  localStorage.clear()
})
afterEach(() => { cleanup() })

const EDIT = {
  properties: {
    description: { title: 'Description', type: 'string' },
    password: { format: 'password', title: 'Password', type: 'string' },
    spec: {
      properties: { auth: { properties: { token: { title: 'Token', type: 'string', writeOnly: true } }, type: 'object' } },
      type: 'object',
    },
  },
  type: 'object',
}
const CREATE_REQUIRED = { properties: { name: { title: 'Name', type: 'string' }, password: { format: 'password', title: 'Password', type: 'string' } }, required: ['password'], type: 'object' }

const data = (schema: unknown, extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { description: 'was here' },
  stringSchema: JSON.stringify(schema),
  submitActionId: 'submit',
  ...extra,
})
const input = (container: HTMLElement, id: string) => container.querySelector<HTMLInputElement>(`input[id$="__${id}"]`) as HTMLInputElement
const sent = (): string => JSON.stringify(handleAction.mock.calls[0][2])
const typeThenClear = (container: HTMLElement, id: string) => {
  fireEvent.change(input(container, id), { target: { value: 'typed' } })
  fireEvent.change(input(container, id), { target: { value: '' } })
}
// Validation and the render after it are asynchronous; the waits return as soon as the condition holds. The same bound the other Form tests use.
const WAIT = { timeout: 30_000 }
const submit = async () => {
  fireEvent.click(screen.getByText('Submit'))
  await vi.waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) }, WAIT)
}

describe('a secret typed into and cleared again', { timeout: 60_000 }, () => {
  it('top level: nothing is sent for it, and the other values are', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(EDIT)} />)
    typeThenClear(container, 'password')
    await submit()
    expect(sent()).not.toContain('password')
    expect(sent()).toContain('was here')
  })

  it('nested: nothing is sent for it, and no empty object is left where it was the only thing', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(EDIT)} />)
    typeThenClear(container, 'spec_auth_token')
    await submit()
    expect(sent()).not.toContain('token')
    expect(sent()).not.toContain('auth')
    expect(sent()).not.toContain('"spec"')
  })

  it('a lone space is a value and is sent', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(EDIT)} />)
    fireEvent.change(input(container, 'password'), { target: { value: ' ' } })
    await submit()
    expect(sent()).toContain('"password":" "')
  })

  it('a normal text field emptied on purpose is still sent empty', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(EDIT)} />)
    fireEvent.change(input(container, 'description'), { target: { value: '' } })
    typeThenClear(container, 'password')
    await submit()
    expect(sent()).toContain('"description":""')
    expect(sent()).not.toContain('password')
  })

  it('an optional secret never touched: no empty string in the request', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(EDIT)} />)
    expect(input(container, 'password').value).toBe('')
    await submit()
    expect(sent()).not.toContain('"password":""')
  })

  it('the Review shows no mask for it, and what the Review then sends holds nothing for it', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(EDIT, { reviewBeforeSubmit: true })} />)
    fireEvent.change(input(container, 'description'), { target: { value: 'changed here' } })
    typeThenClear(container, 'password')
    fireEvent.click(screen.getByText('Review →'))
    await screen.findByRole('heading', { level: 3 }, WAIT)
    expect(screen.queryByText('••••••')).toBeNull()
    // the Review's own button sends what the Review was built from
    const send = screen.getAllByRole('button').find((button) => /^(Create|Save)$/.test(button.textContent ?? ''))
    expect(send).toBeTruthy()
    fireEvent.click(send as HTMLElement)
    await vi.waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) }, WAIT)
    expect(sent()).toContain('changed here')
    expect(sent()).not.toContain('password')
  })
})

describe('a form that requires a secret', { timeout: 60_000 }, () => {
  it('typed and cleared: its own required message is shown and nothing is sent', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(CREATE_REQUIRED, { initialValues: {} })} />)
    typeThenClear(container, 'password')
    fireEvent.click(screen.getByText('Submit'))
    await vi.waitFor(() => { expect(container.querySelector('.ant-form-item-explain-error')?.textContent).toBe('Password is required') }, WAIT)
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('typed: it is sent', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(CREATE_REQUIRED, { initialValues: {} })} />)
    fireEvent.change(input(container, 'password'), { target: { value: 'typed' } })
    await submit()
    expect(sent()).toContain('"password":"typed"')
  })
})
