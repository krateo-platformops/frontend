// @vitest-environment jsdom
/**
 * A Form's submit hands its write the confirmation's `changes` resolved: what the form opened with, and
 * what is being saved, for the fields the CR names, and only those that changed. The control is the same
 * Form with no `changes`, whose action reaches handleAction exactly as the CR wrote it.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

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

const SCHEMA = { properties: { name: { title: 'Name', type: 'string' }, phone: { title: 'Phone', type: 'string' } }, type: 'object' }

const action = (changes?: Array<{ label: string; name: string }>) => ({
  confirmation: { changes, message: 'Save?', okLabel: 'Save', title: 'Save the settings?' },
  headers: [],
  id: 'submit',
  resourceRefId: 'ref',
  type: 'rest' as const,
})

const form = (changes?: Array<{ label: string; name: string }>): FormWidgetData => ({
  actions: { rest: [action(changes)] },
  initialValues: { name: 'jane', phone: '+39 1' },
  schema: SCHEMA,
  submitActionId: 'submit',
})

const submitted = async (widgetData: FormWidgetData, edit: () => void) => {
  render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData} />)
  edit()
  fireEvent.click(screen.getByText('Submit'))
  await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
  return state.handleAction.mock.calls[0][0] as { confirmation: { changes?: unknown } }
}

describe('Form: the confirmation lists what this submit changes', () => {
  it('fills from and to for the changed field only', async () => {
    const sent = await submitted(form([{ label: 'Name', name: 'name' }, { label: 'Phone', name: 'phone' }]), () => {
      fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'maria' } })
    })

    expect(sent.confirmation.changes).toEqual([{ from: 'jane', label: 'Name', name: 'name', to: 'maria' }])
  })

  it('CONTROL: a form whose action names no changes dispatches the action exactly as written', async () => {
    const sent = await submitted(form(), () => {
      fireEvent.change(screen.getByLabelText(/Name/), { target: { value: 'maria' } })
    })

    expect(sent).toEqual(action())
    expect(sent.confirmation.changes).toBeUndefined()
  })
})
