// @vitest-environment jsdom
/**
 * `optionLabels` `disabled` / `disabledReason`: an option that is listed but cannot be chosen, and says why: greyed on its radio card
 * and in a Select's list, the reason under its name. Without them every option can be chosen, as before.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { RadioCardsInput } from './choiceControls'
import { applyFieldConfig } from './fieldConfig'
import Form, { type FormWidgetData } from './Form'
import { labelledOptionsOf } from './labelledOptions'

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

const SCHEMA: JSONSchema4 = { properties: { plan: { enum: ['free', 'team', 'scale'], title: 'Plan', type: 'string' } }, type: 'object' }
const LABELS = [{ name: 'plan',
  options: [
    { label: 'Free', value: 'free' },
    { label: 'Team', value: 'team' },
    { description: 'For production', disabled: true, disabledReason: 'Needs the premium tier', label: 'Scale', value: 'scale' },
  ] }]
const labelled = () => labelledOptionsOf((applyFieldConfig(SCHEMA, { optionLabels: LABELS })!.properties as Record<string, JSONSchema4>).plan)!

describe('optionLabels: disabled options', () => {
  it('writes the disabled flag and its reason on the option, and only on the option that has them', () => {
    expect(labelled().map(({ disabled, reason }) => [disabled ?? false, reason ?? ''])).toEqual([[false, ''], [false, ''], [true, 'Needs the premium tier']])
  })

  it('a reason with no disabled flag is not shown: it says why a thing cannot be done, and this can', () => {
    const plain = applyFieldConfig(SCHEMA, { optionLabels: [{ name: 'plan', options: [{ disabledReason: 'x', label: 'Free', value: 'free' }] }] })!
    expect(labelledOptionsOf((plain.properties as Record<string, JSONSchema4>).plan)![0]).toMatchObject({ label: 'Free' })
    expect(labelledOptionsOf((plain.properties as Record<string, JSONSchema4>).plan)![0].reason).toBeUndefined()
  })

  it('a schema oneOf item carries them too', () => {
    const node: JSONSchema4 = { oneOf: [{ const: 'a', title: 'A' }, { const: 'b', disabled: true, disabledReason: 'Not yet', title: 'B' }] as JSONSchema4[], type: 'string' }
    expect(labelledOptionsOf(node)).toEqual([{ label: 'A', value: 'a' }, { disabled: true, label: 'B', reason: 'Not yet', value: 'b' }])
  })
})

describe('Form: a disabled option in a Select', () => {
  const open = async () => {
    renderForm(widgetData(SCHEMA, { initialValues: { plan: 'free' }, optionLabels: LABELS }))
    fireEvent.mouseDown(await screen.findByRole('combobox'))
  }

  it('is in the list, greyed, with its reason under its name; the others are not', async () => {
    await open()
    await waitFor(() => { expect(document.querySelectorAll('.ant-select-item-option').length).toBe(3) })
    const options = [...document.querySelectorAll('.ant-select-item-option')]
    expect(options.map((option) => option.classList.contains('ant-select-item-option-disabled'))).toEqual([false, false, true])
    expect(options[2].textContent).toContain('Needs the premium tier')
    expect(options[0].textContent).not.toContain('Needs')
  })

  it('CONTROL: without the flag the option can be chosen and shows no reason', async () => {
    renderForm(widgetData(SCHEMA, { initialValues: { plan: 'free' }, optionLabels: [{ name: 'plan', options: [{ label: 'Scale', value: 'scale' }] }] }))
    fireEvent.mouseDown(await screen.findByRole('combobox'))
    await waitFor(() => { expect(document.querySelectorAll('.ant-select-item-option').length).toBe(3) })
    expect(document.querySelectorAll('.ant-select-item-option-disabled')).toHaveLength(0)
  })
})

describe('RadioCardsInput: a disabled option', () => {
  it('is a disabled radio with its reason on the card', () => {
    const { container } = render(<RadioCardsInput label='Plan' options={labelled()} />)
    const radios = [...container.querySelectorAll<HTMLInputElement>('input[type=radio]')]
    expect(radios.map((radio) => radio.disabled)).toEqual([false, false, true])
    expect(container.textContent).toContain('Needs the premium tier')
  })

  it('without disabled, no radio is disabled and no reason is written', () => {
    const { container } = render(<RadioCardsInput label='Plan' options={[{ description: 'a', label: 'A', value: 'a' }, { description: 'b', label: 'B', value: 'b' }]} />)
    expect([...container.querySelectorAll<HTMLInputElement>('input[type=radio]')].some((radio) => radio.disabled)).toBe(false)
  })

  it('the stylesheet steps its name and meaning back, and not its reason', () => {
    const sheet = readFileSync(join(__dirname, 'Form.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    expect(sheet).toMatch(/\.choiceCard:global\(\.ant-radio-wrapper-disabled\) \.choiceCardTitle,\s*\.choiceCard:global\(\.ant-radio-wrapper-disabled\) \.choiceCardText\s*\{[^}]*opacity:\s*0\.55;/)
  })
})
