// @vitest-environment jsdom
/**
 * "Choices that carry meaning" (Form redesign): a labelled `oneOf` whose options each say what they
 * mean is drawn as radio cards (up to 6; beyond that, or with an option left unexplained, the
 * Select it always was); the fields only one choice needs appear once it is picked, saying why; a
 * typed confirmation names what to type and enables the destructive button only on an exact match.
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

/* eslint-disable sort-keys/sort-keys-fix */
const preset = (count: number, describe = true) => ({
  type: 'string',
  title: 'Capability preset',
  oneOf: ['viewer', 'operator', 'editor', 'custom', 'a5', 'a6', 'a7'].slice(0, count).map((value) => ({ const: value, title: value, ...(describe ? { description: `Means ${value}.` } : {}) })),
})
const schemaWith = (presetNode: object) => ({
  type: 'object',
  properties: {
    name: { title: 'Name', type: 'string' },
    preset: presetNode,
    verbs: { title: 'Verbs', type: 'array', items: { type: 'string' } },
  },
  required: ['name', 'preset'],
})
/* eslint-enable sort-keys/sort-keys-fix */

const widgetData = (schema: object, extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { name: 'ada' },
  stringSchema: JSON.stringify(schema),
  submitActionId: 'submit',
  ...extra,
})

const renderForm = (data: FormWidgetData) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
const submit = () => { fireEvent.submit(document.querySelector('form') as HTMLFormElement) }
/** The preset field's own item: the framed form also draws the phone's section select, which is not this field. */
const presetItem = () => screen.getByText('Capability preset', { selector: '[class*="fieldName"]' }).closest('.ant-form-item') as HTMLElement
const verbsShown = () => screen.queryByText('Verbs', { selector: '[class*="fieldName"]' }) !== null

describe('Form: choices that carry meaning', () => {
  it('draws a described labelled oneOf as radio cards, each with its meaning', () => {
    renderForm(widgetData(schemaWith(preset(4))))
    expect(screen.getAllByRole('radio')).toHaveLength(4)
    expect(screen.getByText('Means operator.')).toBeTruthy()
    expect(presetItem().querySelector('.ant-select')).toBeNull()
  })

  it('keeps the Select beyond 6 options, and when an option has no description', () => {
    const { unmount } = renderForm(widgetData(schemaWith(preset(7))))
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(presetItem().querySelector('.ant-select')).not.toBeNull()
    unmount()
    const undescribed = { ...preset(3), oneOf: [{ const: 'viewer', description: 'Reads.', title: 'viewer' }, { const: 'editor', title: 'editor' }] }
    renderForm(widgetData(schemaWith(undescribed)))
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
  })

  it('leaves a plain enum to the segmented control / Select of its own rule', () => {
    // Two groups besides name and the loose fields: four sections, so the form is framed, which is where segments are drawn (sections.ts isFramed).
    const framed = schemaWith({ enum: ['a', 'b'], title: 'Capability preset', type: 'string' }) as { properties: Record<string, unknown> }
    framed.properties.limits = { properties: { cpu: { type: 'string' } }, type: 'object' }
    framed.properties.network = { properties: { port: { type: 'string' } }, type: 'object' }
    renderForm(widgetData(framed))
    expect(document.querySelector('.ant-segmented')).not.toBeNull()
  })

  it('shows the fields only custom needs once custom is picked, with the reason, and does not submit them before', async () => {
    const data = widgetData(schemaWith(preset(4)), {
      displayingDependencies: [{ dependsOn: { conditionType: 'value', name: 'preset', value: { stringValue: 'custom', type: 'string' } }, name: 'verbs' }],
    })
    renderForm(data)
    expect(verbsShown()).toBe(false)
    fireEvent.click(screen.getByLabelText(/operator/))
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    expect(handleAction.mock.calls[0][2]).toEqual({ name: 'ada', preset: 'operator' })
    handleAction.mockClear()
    fireEvent.click(screen.getByLabelText(/custom/))
    await waitFor(() => { expect(verbsShown()).toBe(true) })
    expect(screen.getByText('Shown because Capability preset is custom')).toBeTruthy()
  })
})

describe('Form: choices that carry meaning, in a form with one section', () => {
  // Flat string fields only, none of them a location key (name, namespace…): one section, so the form has no frame (Form.tsx framed = more than one section).
  const flat = (presetNode: object) => ({
    properties: { owner: { title: 'Owner', type: 'string' }, preset: presetNode },
    required: ['owner', 'preset'],
    type: 'object',
  })
  const choiceItem = () => screen.getByText('Capability preset', { selector: '[class*="fieldName"]' }).closest('.ant-form-item') as HTMLElement

  it('draws a fully described labelled oneOf as radio cards without a frame', () => {
    renderForm(widgetData(flat(preset(3))))
    expect(document.querySelector('[class*="formFramed"]')).toBeNull()
    expect(screen.getAllByRole('radio')).toHaveLength(3)
    expect(screen.getByText('Means operator.')).toBeTruthy()
    expect(choiceItem().querySelector('.ant-select')).toBeNull()
  })

  it('keeps the Select when one option has no description, without a frame', () => {
    const undescribed = { ...preset(3), oneOf: [{ const: 'viewer', description: 'Reads.', title: 'viewer' }, { const: 'editor', title: 'editor' }] }
    renderForm(widgetData(flat(undescribed)))
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
    expect(choiceItem().querySelector('.ant-select')).not.toBeNull()
  })

  it('does not turn a plain enum into segments without a frame (segments stay in the frame)', () => {
    renderForm(widgetData(flat({ enum: ['a', 'b'], title: 'Capability preset', type: 'string' })))
    expect(document.querySelector('.ant-segmented')).toBeNull()
    expect(screen.queryAllByRole('radio')).toHaveLength(0)
  })

  it('posts the chosen value like any other choice', async () => {
    renderForm(widgetData(flat(preset(3)), { initialValues: { owner: 'ada' } }))
    fireEvent.click(screen.getByLabelText(/operator/))
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    expect(handleAction.mock.calls[0][2]).toEqual({ owner: 'ada', preset: 'operator' })
    handleAction.mockClear()
  })
})

describe('Form: typed confirmation', () => {
  const data = () => widgetData(
    { properties: { name: { title: 'Name', type: 'string' } }, type: 'object' },
    { buttonConfig: { primary: { label: 'Retire cluster' } }, initialValues: { name: 'prod-eu-1' }, typedConfirmation: { prompt: 'Type the cluster name to confirm', text: 'prod-eu-1' } },
  )
  const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Retire cluster' })
  const input = () => screen.getByLabelText<HTMLInputElement>(/Type the cluster name to confirm/)
  const type = (value: string) => { fireEvent.change(input(), { target: { value } }) }

  it('draws its own required input, names exactly what to type, and keeps the button disabled until it matches', async () => {
    renderForm(data())
    expect(screen.getByText('Type prod-eu-1 exactly, as shown, to enable Retire cluster.')).toBeTruthy()
    expect(button().disabled).toBe(true)
    type('prod-eu-')
    expect(button().disabled).toBe(true)
    type('PROD-EU-1')
    expect(button().disabled).toBe(true)
    type('prod-eu-1 ')
    expect(button().disabled).toBe(true)
    type('prod-eu-1')
    await waitFor(() => { expect(button().disabled).toBe(false) })
  })

  it('counts the characters left only while the typed text is the start of the text', () => {
    renderForm(data())
    expect(screen.queryByText(/more character/)).toBeNull()
    type('prod-eu-')
    expect(screen.getByText('1 more character')).toBeTruthy()
    type('prod')
    expect(screen.getByText('5 more characters')).toBeTruthy()
    type('prod-xx')
    expect(screen.queryByText(/more character/)).toBeNull()
    type('prod-eu-1')
    expect(screen.queryByText(/more character/)).toBeNull()
  })

  it('does not submit on a mismatch even when the form is submitted directly', async () => {
    renderForm(data())
    type('nope')
    submit()
    await new Promise((resolve) => { setTimeout(resolve, 50) })
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('never sends what was typed, and clears it after the submit', async () => {
    renderForm(data())
    type('prod-eu-1')
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    const values = handleAction.mock.calls[0][2] as Record<string, unknown>
    expect(values).toEqual({ name: 'prod-eu-1' })
    expect(JSON.stringify(values)).not.toContain('Type the cluster')
    await waitFor(() => { expect(input().value).toBe('') })
    expect(button().disabled).toBe(true)
  })
})
