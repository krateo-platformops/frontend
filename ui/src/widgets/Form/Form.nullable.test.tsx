/**
 * A schema that writes "this or null" as a type list (`type: ["object", "null"]`), and an object the person never opened. Editing an
 * existing object must show every stored object as fields (never "[object Object]"), send back what it did not touch exactly as it was
 * stored (a stored null stays null, an object stays the same object), and send nothing for an optional block nobody filled.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { pruneEmptyObjects } from '../../utils/pruneEmptyObjects'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: null, nonce: 1 }),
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
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
beforeEach(() => { handleAction.mockClear() })
afterEach(cleanup)

const renderForm = (schema: Record<string, unknown>, initialValues?: Record<string, unknown>) => {
  render(
    <Form
      resourcesRefs={{ items: [] }}
      uid='form'
      widgetData={{
        actions: { rest: [{ id: 'submit', resourceRefId: 'r', type: 'rest' }] },
        buttonConfig: { primary: { label: 'Save' } },
        initialValues,
        schema,
        submitActionId: 'submit',
      } as unknown as FormWidgetData}
    />,
  )
}
const submit = () => { fireEvent.click(screen.getByRole('button', { name: /Save/ })) }
const sent = () => pruneEmptyObjects(handleAction.mock.calls[0]?.[2]) as Record<string, unknown>

// A small general sample of what a blueprint's values schema looks like: nullable objects holding objects, lists, numbers and flags,
// and an optional block of its own with required fields.
const schema = {
  properties: {
    contract: { properties: { a: { type: 'string' }, b: { type: 'string' }, c: { type: 'string' } }, required: ['a', 'b', 'c'], type: 'object' },
    enabled: { type: ['boolean', 'null'] },
    name: { type: 'string' },
    network: { properties: { host: { type: 'string' }, ports: { items: { type: 'integer' }, type: ['array', 'null'] } }, type: ['object', 'null'] },
    replicas: { type: ['integer', 'null'] },
    schedule: { properties: { every: { type: 'string' } }, type: ['object', 'null'] },
    settings: { properties: { limits: { properties: { cpu: { type: 'integer' } }, type: ['object', 'null'] }, mode: { type: 'string' } }, type: ['object', 'null'] },
  },
  required: ['name'],
  type: 'object',
} as const

const stored = {
  enabled: null,
  name: 'demo',
  network: { host: 'h', ports: [80, 443] },
  replicas: 3,
  schedule: null,
  settings: { limits: { cpu: 2 }, mode: 'fast' },
}

describe('editing an object whose schema has nullable types', () => {
  it('shows every stored object as fields, never as "[object Object]"', async () => {
    renderForm(schema, stored)
    await screen.findByDisplayValue('fast')
    expect(screen.getByDisplayValue('h')).toBeTruthy()
    expect(screen.getByDisplayValue('2')).toBeTruthy()
    const shown = [...document.querySelectorAll('input, textarea')].map((element) => (element as HTMLInputElement).value)
    expect(shown.filter((value) => value.includes('[object'))).toEqual([])
    expect(document.body.textContent).not.toContain('[object Object]')
  })

  it('sends what was not touched exactly as stored after ONE field changed: objects deep-equal, nulls null, no block nobody filled', async () => {
    renderForm(schema, stored)
    const mode = await screen.findByDisplayValue('fast')
    fireEvent.change(mode, { target: { value: 'slow' } })
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    expect(sent()).toEqual({ ...stored, settings: { limits: { cpu: 2 }, mode: 'slow' } })
    expect('contract' in sent()).toBe(false)
    expect(JSON.stringify(sent())).not.toContain('[object')
    expect(sent().schedule).toBeNull()
    expect(sent().enabled).toBeNull()
  })

  it('sends the stored objects as they are when nothing at all was touched', async () => {
    renderForm(schema, stored)
    await screen.findByDisplayValue('fast')
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    expect(sent()).toEqual(stored)
  })

  it('fills a stored null block when the person writes in it', async () => {
    renderForm(schema, stored)
    await screen.findByDisplayValue('fast')
    const every = screen.getByLabelText(/Every/)
    fireEvent.change(every, { target: { value: '5m' } })
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    expect(sent().schedule).toEqual({ every: '5m' })
  })
})

describe('a text control is never handed an object', () => {
  it('a union of two types holding an object is shown as JSON, and goes back unchanged', async () => {
    const union = { properties: { name: { type: 'string' }, value: { type: ['string', 'integer'] } }, type: 'object' }
    renderForm(union, { name: 'x', value: { a: 1 } })
    await screen.findByDisplayValue('x')
    const shown = [...document.querySelectorAll('input, textarea')].map((element) => (element as HTMLInputElement).value)
    expect(shown.filter((value) => value.includes('[object'))).toEqual([])
    expect(shown.some((value) => value.includes('"a": 1'))).toBe(true)
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    expect(sent()).toEqual({ name: 'x', value: { a: 1 } })
  })
})

describe('an optional block with required fields and a default', () => {
  const withDefault = {
    properties: {
      name: { type: 'string' },
      tuning: { properties: { level: { default: 'normal', type: 'string' }, owner: { type: 'string' } }, required: ['owner'], type: 'object' },
    },
    required: ['name'],
    type: 'object',
  }

  it('is not started by its own default: the form can be sent without it', async () => {
    renderForm(withDefault, { name: 'x' })
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    expect(screen.queryByText('Owner is required')).toBeNull()
  })

  it('owes its required field as soon as another field of it is filled', async () => {
    renderForm(withDefault, { name: 'x' })
    const level = await screen.findByDisplayValue('normal')
    fireEvent.change(level, { target: { value: 'high' } })
    submit()
    await screen.findByText('Owner is required')
    expect(handleAction).not.toHaveBeenCalled()
  })
})
