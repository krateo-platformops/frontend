// @vitest-environment jsdom
/**
 * A list of objects whose `hiddenFields` are not drawn (the sections of a dashboard: id and label ride with
 * the row, only the switches are shown). Those fields are not registered with the form, so what the form
 * reads from its registered fields lacks them: the drawer must still open at no unsaved change, a switch
 * must count one, a reorder must keep each id with its row, and what is sent must keep the hidden fields.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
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
    sections: {
      type: 'array',
      title: 'Sections',
      items: {
        type: 'object',
        properties: {
          id: { type: 'string' },
          label: { type: 'string' },
          visible: { type: 'boolean', title: 'Show' },
        },
      },
    },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const ROWS = [
  { id: 'stats', label: 'Stat cards', visible: true },
  { id: 'health', label: 'Health', visible: true },
  { id: 'needs', label: 'Needs you', visible: false },
]

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { sections: ROWS },
  objectFields: [{ displayField: 'label', fixedRows: true, hiddenFields: ['id', 'label'], path: 'sections', reorderable: true }],
  schema: SCHEMA,
  submitActionId: 'submit',
  ...extra,
})

const said = () => document.querySelector('[data-form-unsaved]')?.textContent
const renderForm = (data = widgetData()) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
const sent = () => (state.handleAction.mock.calls[0] as unknown[])[2] as { sections: Array<{ id: string; label: string; visible: boolean }> }

describe('Form in a drawer: a list with hidden fields', () => {
  it('opens with no unsaved change', async () => {
    renderForm()
    await waitFor(() => { expect(screen.getAllByRole('switch')).toHaveLength(3) })
    expect(said()).toBeUndefined()
  })

  it('counts one change for one switch', async () => {
    renderForm()
    fireEvent.click(screen.getAllByRole('switch')[0])
    await waitFor(() => { expect(said()).toBe('1 unsaved change') })
  })

  it('a reorder keeps each id and label with its row, in what is sent', async () => {
    renderForm(widgetData({ reviewBeforeSubmit: false }))
    fireEvent.click(screen.getByLabelText('Move Stat cards down'))
    fireEvent.click(screen.getByRole('button', { name: /Save|Submit|Confirm|Create/ }))
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    expect(sent().sections).toEqual([
      { id: 'health', label: 'Health', visible: true },
      { id: 'stats', label: 'Stat cards', visible: true },
      { id: 'needs', label: 'Needs you', visible: false },
    ])
  })

  it('what is sent keeps the hidden fields of every row (no reorder, one switch)', async () => {
    renderForm(widgetData({ reviewBeforeSubmit: false }))
    fireEvent.click(screen.getAllByRole('switch')[2])
    fireEvent.click(screen.getByRole('button', { name: /Save|Submit|Confirm|Create/ }))
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    expect(sent().sections).toEqual([
      { id: 'stats', label: 'Stat cards', visible: true },
      { id: 'health', label: 'Health', visible: true },
      { id: 'needs', label: 'Needs you', visible: true },
    ])
  })
})

describe('Form in a drawer: one definition of what is sent', () => {
  it('removing a row in the middle leaves the other rows their own ids and labels', async () => {
    renderForm(widgetData({ objectFields: [{ displayField: 'label', hiddenFields: ['id', 'label'], path: 'sections' }], reviewBeforeSubmit: false }))
    fireEvent.click(screen.getAllByLabelText(/^Remove/)[1])
    fireEvent.click(screen.getByRole('button', { name: /Save|Submit|Confirm|Create/ }))
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    expect(sent().sections).toEqual([
      { id: 'stats', label: 'Stat cards', visible: true },
      { id: 'needs', label: 'Needs you', visible: false },
    ])
  })

  it('a field hidden by its condition is not counted: the count is what will be sent', async () => {
    const schema = { properties: { kind: { title: 'Kind', type: 'string' }, note: { title: 'Note', type: 'string' } }, type: 'object' }
    renderForm({
      actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
      displayingDependencies: [{ dependsOn: { conditionType: 'value', name: 'kind', value: { stringValue: 'show', type: 'string' } }, name: 'note' }],
      initialValues: { kind: 'show', note: 'first' },
      schema,
      submitActionId: 'submit',
    })
    fireEvent.change(screen.getByLabelText('Note'), { target: { value: 'second' } })
    await waitFor(() => { expect(said()).toBe('1 unsaved change') })
    fireEvent.change(screen.getByLabelText('Kind'), { target: { value: 'hide' } })
    await waitFor(() => { expect(screen.queryByLabelText('Note')).toBeNull() })
    await waitFor(() => { expect(said()).toBe('1 unsaved change') })
  })

  it('a list inside the rows of another list keeps its hidden fields too', async () => {
    const nested = {
      properties: {
        groups: {
          items: {
            properties: {
              items: { items: { properties: { id: { type: 'string' }, on: { title: 'On', type: 'boolean' } }, type: 'object' }, title: 'Items', type: 'array' },
              name: { title: 'Group', type: 'string' },
            },
            type: 'object',
          },
          title: 'Groups',
          type: 'array',
        },
      },
      type: 'object',
    }
    renderForm({
      actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
      initialValues: { groups: [{ items: [{ id: 'a1', on: true }, { id: 'a2', on: false }], name: 'A' }] },
      objectFields: [{ fixedRows: true, hiddenFields: ['id'], path: 'groups.items' }],
      reviewBeforeSubmit: false,
      schema: nested,
      submitActionId: 'submit',
    } as unknown as FormWidgetData)
    fireEvent.click(screen.getAllByRole('switch')[1])
    fireEvent.click(screen.getByRole('button', { name: /Save|Submit|Confirm|Create/ }))
    await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(1) })
    expect((state.handleAction.mock.calls[0] as unknown[])[2]).toEqual({ groups: [{ items: [{ id: 'a1', on: true }, { id: 'a2', on: true }], name: 'A' }] })
  })
})
