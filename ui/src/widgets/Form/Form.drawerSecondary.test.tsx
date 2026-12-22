// @vitest-environment jsdom
/**
 * A drawer form's `secondaryActions` ("Test connection") run with the form's CURRENT values, so they are needed exactly after
 * a value was typed. The edited form's action bar (the unsaved bar) used to replace them: the button disappeared as soon as
 * something changed. They stay in the bar, beside Discard and Save.
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, type Mock, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

const state = vi.hoisted(() => ({
  close: null as unknown as Mock,
  handleAction: null as unknown as Mock,
  insideDrawer: true,
  setDrawerData: null as unknown as Mock,
  slot: null as HTMLElement | null,
}))

vi.mock('../../hooks/useHandleActions', async () => {
  const { vi: hoistedVi } = await import('vitest')
  state.handleAction = hoistedVi.fn(() => Promise.resolve())
  return { useHandleAction: () => ({ handleAction: state.handleAction, isActionLoading: false }) }
})
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', async () => {
  const { vi: hoistedVi } = await import('vitest')
  state.close = hoistedVi.fn()
  state.setDrawerData = hoistedVi.fn()
  return { useDrawerContext: () => ({ close: state.close, footerSlot: state.slot, insideDrawer: state.insideDrawer, setDrawerData: state.setDrawerData }) }
})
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
beforeEach(() => {
  state.insideDrawer = true
  state.slot = document.body.appendChild(document.createElement('div'))
  state.handleAction.mockClear()
  state.close.mockClear()
  state.setDrawerData.mockClear()
})
afterEach(() => {
  cleanup()
  state.slot?.remove()
})

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [
    { headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' },
    { headers: [], id: 'check', resourceRefId: 'ref', type: 'rest' },
  ] },
  initialValues: { name: 'orders-db' },
  schema: { properties: { name: { title: 'Name', type: 'string' } }, type: 'object' },
  secondaryActions: [{ actionId: 'check', label: 'Test connection' }],
  submitActionId: 'submit',
  ...extra,
})

const footer = () => within(state.slot as HTMLElement)

describe('Form in a drawer: secondaryActions', () => {
  it('are in the footer before anything is typed', () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    expect(footer().getByRole('button', { name: 'Test connection' })).toBeTruthy()
  })

  it('stay in the footer, beside Cancel and Save, once a value changed, and run with what was typed', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'orders-db-2' } })
    await waitFor(() => { expect(state.slot?.querySelector('[data-form-unsaved]')).not.toBeNull() })
    const check = footer().getByRole('button', { name: 'Test connection' })
    expect(check.closest('[data-form-drawer-footer]')).not.toBeNull()
    expect(footer().getByRole('button', { name: 'Cancel' })).toBeTruthy()
    fireEvent.click(check)
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    const [action, , values] = state.handleAction.mock.calls[0] as [{ id: string }, unknown, Record<string, unknown>]
    expect(action.id).toBe('check')
    expect(values.name).toBe('orders-db-2')
  })
})
