// @vitest-environment jsdom
/**
 * A Form's submit hands its write the confirmation with `fields` read: the answers the CR names fill the placeholders of the
 * title, and a secret answer is the mask, never the value. The control is the same Form with no `fields`, whose action reaches
 * handleAction exactly as the CR wrote it.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import { resolveMessageKeys } from '../../i18n'
import { SECRET_MASK } from '../../utils/secretFields'

import Form, { type FormWidgetData } from './Form'

const state = vi.hoisted(() => ({
  handleAction: null as unknown as Mock,
  loading: false,
  notifyError: null as unknown as Mock,
}))

vi.mock('../../hooks/useHandleActions', async () => {
  const { vi: hoistedVi } = await import('vitest')
  state.handleAction = hoistedVi.fn(() => Promise.resolve())
  return { useHandleAction: () => ({ handleAction: state.handleAction, isActionLoading: state.loading }) }
})
vi.mock('antd/es/app/useApp', async () => {
  const { vi: hoistedVi } = await import('vitest')
  state.notifyError = hoistedVi.fn()
  return { default: () => ({ message: {}, modal: {}, notification: { error: state.notifyError, info: hoistedVi.fn(), success: hoistedVi.fn() } }) }
})
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: null, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }),
}))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))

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
  state.loading = false
  state.handleAction.mockClear()
  state.notifyError.mockClear()
})
afterEach(() => {
  cleanup()
  localStorage.clear()
})

const SCHEMA = { properties: { name: { title: 'Name', type: 'string' }, token: { format: 'password', title: 'Token', type: 'string' } }, type: 'object' }
const TITLE_KEY = 'app.common.action-confirmation.type-to-confirm.label'

const form = (field: string | undefined): FormWidgetData => resolveMessageKeys<FormWidgetData>({
  actions: { rest: [{
    confirmation: { ...(field ? { fields: [{ field, param: 'name' }] } : {}), message: 'm', okLabel: 'Save', title: 'The written title', titleKey: TITLE_KEY },
    headers: [],
    id: 'submit',
    resourceRefId: 'ref',
    type: 'rest' as const,
  }] },
  initialValues: { name: 'jane' },
  schema: SCHEMA,
  submitActionId: 'submit',
})

const submitted = async (widgetData: FormWidgetData, edit: () => void) => {
  render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData} />)
  edit()
  fireEvent.click(screen.getByText('Submit'))
  await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
  return state.handleAction.mock.calls[0][0] as { confirmation: { fields?: unknown; title: string } }
}

describe('Form: the confirmation says the answers', () => {
  it('fills the placeholder from the answer the person just typed', async () => {
    const sent = await submitted(form('name'), () => { fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'maria' } }) })
    expect(sent.confirmation.title).toBe('Type maria to confirm')
    expect(sent.confirmation.fields).toBeUndefined()
  })

  it('a secret field is the mask, and the typed value is nowhere in what the dialog is handed', async () => {
    const sent = await submitted(form('token'), () => { fireEvent.change(screen.getByLabelText(/Token/), { target: { value: 'hunter2-the-secret' } }) })
    expect(sent.confirmation.title).toBe(`Type ${SECRET_MASK} to confirm`)
    expect(JSON.stringify(sent.confirmation)).not.toContain('hunter2')
  })

  it('CONTROL: a form whose confirmation names no fields leaves the written title, key resolved as before', async () => {
    const sent = await submitted(form(undefined), () => { fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'maria' } }) })
    expect(sent.confirmation.fields).toBeUndefined()
    expect(sent.confirmation.title).toBe('The written title')
  })
})

describe('Form: a confirmation keeps the name of a choice that is no longer offered', () => {
  const title = (value: string) => ({ const: value, title: `${value.toUpperCase()} · App` })
  const moved = (field: string, offered: string[], list: boolean): FormWidgetData => {
    const choice = { oneOf: offered.map(title), type: 'string' }
    return {
      ...form(field),
      initialValues: { picked: list ? ['a', 'b'] : 'b' },
      schema: { properties: { picked: list ? { items: choice, title: 'Apps', type: 'array' } : { ...choice, title: 'App' } }, type: 'object' },
    }
  }

  it.each([
    ['a single value', false, 'Type B · App (no longer available) to confirm'],
    ['one of two in a list', true, 'Type A · App and B · App (no longer available) to confirm'],
  ])('%s that the next schema version drops is named as before, and marked', async (_name, list, expected) => {
    const view = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={moved('picked', ['a', 'b'], list)} />)
    view.rerender(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={moved('picked', ['a', 'c'], list)} />)
    fireEvent.click(screen.getByText('Submit'))
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    expect((state.handleAction.mock.calls[0][0] as { confirmation: { title: string } }).confirmation.title).toBe(expected)
  })
})
