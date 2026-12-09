// @vitest-environment jsdom
/**
 * Editing in a drawer (mockup "Editing in a drawer"): the actions sit in the drawer's footer under the
 * fields with how many values changed, the outline is a "Jump to" select that still says each section's
 * state, and the Review lists only what changes, old to new, with "Show unchanged" one click away.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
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

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const SCHEMA = {
  type: 'object',
  properties: {
    name: { type: 'string', title: 'Name' },
    instances: { type: 'integer', title: 'Instances' },
    storage: {
      type: 'object',
      title: 'Storage',
      properties: {
        size: { type: 'string', title: 'Size' },
        class: { type: 'string', title: 'Class' },
      },
    },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ confirmation: { changes: [{ label: 'Name', name: 'name' }], message: 'Save?', okLabel: 'Save', title: 'Save?' }, headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { instances: 3, name: 'orders-db', storage: { class: 'fast', size: '20Gi' } },
  reviewBeforeSubmit: true,
  schema: SCHEMA,
  submitActionId: 'submit',
  ...extra,
})

const footer = () => within(state.slot as HTMLElement)
const renderForm = (data = widgetData()) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
const setSize = (value: string) => { fireEvent.change(screen.getByLabelText('Size'), { target: { value } }) }

describe('Form in a drawer: the footer', () => {
  it('holds the actions under the fields, not in the form and not in the header', () => {
    const { container } = renderForm()
    expect(footer().getByRole('button', { name: 'Cancel' })).toBeTruthy()
    expect(footer().getByRole('button', { name: 'Review changes' })).toBeTruthy()
    expect(footer().queryByRole('button', { name: 'Reset' })).toBeNull()
    expect(container.querySelector('[data-form-drawer-footer]')).toBeNull()
    // The drawer is asked for a footer to fill, and for no header buttons.
    expect(state.setDrawerData).toHaveBeenCalledWith(expect.objectContaining({ footer: true }))
    expect(state.setDrawerData.mock.calls.some(([data]) => typeof data === 'object' && data !== null && 'extra' in data)).toBe(false)
  })

  it('CONTROL: a form outside a drawer keeps its own action bar and has no footer', () => {
    state.insideDrawer = false
    const { container } = renderForm()
    expect(footer().queryByRole('button')).toBeNull()
    expect(container.querySelector('button[type="submit"]')).not.toBeNull()
  })

  it('says nothing about changes until a value changes, then counts them', async () => {
    renderForm()
    expect(document.querySelector('[data-form-unsaved]')).toBeNull()
    const said = () => document.querySelector('[data-form-unsaved]')?.textContent
    setSize('50Gi')
    await waitFor(() => { expect(said()).toBe('1 unsaved change') })
    fireEvent.change(screen.getByLabelText('Class'), { target: { value: 'slow' } })
    await waitFor(() => { expect(said()).toBe('2 unsaved changes') })
    setSize('20Gi')
    await waitFor(() => { expect(said()).toBe('1 unsaved change') })
  })

  it('Cancel leaves through the drawer own way out', async () => {
    renderForm()
    await userEvent.click(footer().getByRole('button', { name: 'Cancel' }))
    expect(state.close).toHaveBeenCalledTimes(1)
  })

  it('without a Review the primary is the form own label and submits', async () => {
    renderForm(widgetData({ reviewBeforeSubmit: false }))
    expect(footer().queryByRole('button', { name: 'Review changes' })).toBeNull()
    setSize('50Gi')
    await userEvent.click(footer().getByRole('button', { name: 'Submit' }))
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
  })
})

describe('Form in a drawer: Jump to', () => {
  it('replaces the outline with a select of the sections, with their changes', async () => {
    const { container } = renderForm()
    expect(container.querySelector('nav')).toBeNull()
    expect(screen.getByText('Jump to')).toBeTruthy()
    // Jump to is the only section chooser: the outline's phone select (aria-label Sections) is not drawn beside it.
    expect(screen.queryByRole('combobox', { name: 'Sections' })).toBeNull()
    expect(screen.getAllByRole('combobox')).toHaveLength(1)
    setSize('50Gi')
    const jump = screen.getByRole('combobox', { name: 'Jump to' })
    await userEvent.click(jump)
    // The options of THIS select: the dropdown that holds the listbox it controls (another select has its own).
    const listId = jump.getAttribute('aria-controls') ?? ''
    await waitFor(() => {
      const dropdown = document.getElementById(listId)?.closest('.ant-select-dropdown')
      const options = [...(dropdown?.querySelectorAll('.ant-select-item-option') ?? [])].map((option) => option.textContent)
      expect(options).toEqual(['Name and location', 'General', 'Storage1 changed'])
    })
  })

  it('CONTROL: outside a drawer the outline is the nav and there is no select', () => {
    state.insideDrawer = false
    const { container } = renderForm()
    expect(container.querySelector('nav')).not.toBeNull()
    expect(screen.queryByText('Jump to')).toBeNull()
    // and the query that finds no phone select in a drawer does find the outline's here
    expect(screen.queryByRole('combobox', { name: 'Sections' })).not.toBeNull()
  })
})

describe('Form in a drawer: the Review of an edit', () => {
  const review = async () => {
    setSize('50Gi')
    await waitFor(() => { expect(document.querySelector('[data-form-unsaved]')).not.toBeNull() })
    await userEvent.click(footer().getByRole('button', { name: 'Review changes' }))
    await screen.findByText('1 change')
  }

  it('lists only what changes, old to new, with Show unchanged one click away', async () => {
    renderForm()
    await review()
    const card = document.querySelector('[data-form-change-review]') as HTMLElement
    expect(within(card).getByText('Storage · Size')).toBeTruthy()
    expect(card.querySelector('del')?.textContent).toBe('20Gi')
    expect(card.querySelector('ins')?.textContent).toBe('50Gi')
    expect(within(card).queryByText('Instances')).toBeNull()

    await userEvent.click(within(card).getByRole('button', { name: 'Show unchanged · 3' }))
    expect(within(card).getByText('Instances')).toBeTruthy()
    expect(card.querySelectorAll('[data-change="changed"]').length).toBe(1)
    expect(card.querySelector('[data-change="changed"]')?.textContent).toContain('Storage · Size')
  })

  it('says it is the Review in the drawer header, and Save N changes in the footer', async () => {
    renderForm()
    await review()
    expect(state.setDrawerData).toHaveBeenLastCalledWith({ footer: true, tag: 'Review changes' })
    expect(footer().getByRole('button', { name: 'Back' })).toBeTruthy()
    expect(footer().getByRole('button', { name: 'Save 1 change' })).toBeTruthy()
  })

  it('Back returns to the fields with what was typed', async () => {
    renderForm()
    await review()
    await userEvent.click(footer().getByRole('button', { name: 'Back' }))
    expect((screen.getByLabelText<HTMLInputElement>('Size')).value).toBe('50Gi')
    expect(footer().getByRole('button', { name: 'Review changes' })).toBeTruthy()
  })

  it('saves once, and its confirmation does not list the changes the Review just showed', async () => {
    renderForm()
    await review()
    await act(async () => { await userEvent.click(footer().getByRole('button', { name: 'Save 1 change' })) })
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    const [sent, , values] = state.handleAction.mock.calls[0] as [{ confirmation: { changes?: unknown; message: string } }, unknown, { storage: { size: string } }]
    expect(sent.confirmation.message).toBe('Save?')
    expect(sent.confirmation.changes).toBeUndefined()
    expect(values.storage.size).toBe('50Gi')
  })

  it('CONTROL: outside a drawer the confirmation still lists what the CR named', async () => {
    state.insideDrawer = false
    renderForm(widgetData({ reviewBeforeSubmit: false }))
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'orders-2' } })
    fireEvent.click(screen.getByText('Submit'))
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    const [sent] = state.handleAction.mock.calls[0] as [{ confirmation: { changes: unknown } }]
    expect(sent.confirmation.changes).toEqual([{ from: 'orders-db', label: 'Name', name: 'name', to: 'orders-2' }])
  })
})
