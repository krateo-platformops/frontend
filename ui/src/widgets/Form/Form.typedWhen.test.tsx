// @vitest-environment jsdom
/**
 * `typedConfirmation.when`: the confirmation asks only while a field holds the value it names.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
let agentDraft: Record<string, unknown> | null = null

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: agentDraft, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }),
}))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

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
beforeEach(() => {
  handleAction.mockClear()
  agentDraft = null
  localStorage.clear()
})
afterEach(() => { cleanup() })

const widgetData = (schema: object, extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { name: 'ada' },
  stringSchema: JSON.stringify(schema),
  submitActionId: 'submit',
  ...extra,
})

const renderForm = (data: FormWidgetData) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)

describe('Form: typedConfirmation.when', () => {
  const data = () => widgetData(
    { properties: { group: { enum: ['portal', 'admin'], title: 'Group', type: 'string' } }, type: 'object' },
    { buttonConfig: { primary: { label: 'Create user' } }, initialValues: { group: 'portal' }, typedConfirmation: { prompt: 'Type administrator to confirm', text: 'administrator', when: { equals: 'admin', field: 'group' } } },
  )
  const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Create user' })

  it('asks for nothing while the other choice is picked, and the button is free', () => {
    renderForm(data())
    expect(screen.queryByLabelText(/Type administrator to confirm/)).toBeNull()
    expect(button().disabled).toBe(false)
  })

  const pick = async (value: string) => {
    fireEvent.mouseDown(screen.getByRole('combobox', { name: /Group/ }))
    await waitFor(() => { expect(document.querySelector(`.ant-select-item-option[title="${value}"]`)).not.toBeNull() })
    fireEvent.click(document.querySelector(`.ant-select-item-option[title="${value}"]`)!)
  }

  it('asks, and blocks until it is typed, once the named value is picked; and stops asking when it is changed back', async () => {
    renderForm(data())
    await pick('admin')
    await waitFor(() => { expect(screen.getByLabelText(/Type administrator to confirm/)).toBeTruthy() })
    expect(button().disabled).toBe(true)
    fireEvent.change(screen.getByLabelText(/Type administrator to confirm/), { target: { value: 'administrator' } })
    await waitFor(() => { expect(button().disabled).toBe(false) })
    await pick('portal')
    await waitFor(() => { expect(screen.queryByLabelText(/Type administrator to confirm/)).toBeNull() })
    expect(button().disabled).toBe(false)
  })

  it('CONTROL: without `when` it always asks', () => {
    renderForm(widgetData(
      { properties: { group: { enum: ['portal', 'admin'], title: 'Group', type: 'string' } }, type: 'object' },
      { buttonConfig: { primary: { label: 'Create user' } }, initialValues: { group: 'portal' }, typedConfirmation: { prompt: 'Type administrator to confirm', text: 'administrator' } },
    ))
    expect(screen.getByLabelText(/Type administrator to confirm/)).toBeTruthy()
    expect(button().disabled).toBe(true)
  })
})
