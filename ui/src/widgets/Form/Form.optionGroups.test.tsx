// @vitest-environment jsdom
/**
 * `group` on an option (`optionLabels`, or a schema `oneOf` item): the Select's open list draws the options under their headings, so a
 * choice with two kinds of entries ("Tenants", "Platform") reads as two lists. Without any group the list is flat, as before.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { applyFieldConfig } from './fieldConfig'
import Form, { type FormWidgetData } from './Form'
import { groupedOptions, labelledOptionsOf } from './labelledOptions'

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

const SCHEMA: JSONSchema4 = { properties: { ns: { enum: ['shop', 'team-b', 'krateo-system', 'kube-system', 'orders', 'wayne', 'acme'], title: 'Namespace', type: 'string' } }, type: 'object' }
const LABELS = [{ name: 'ns',
  options: [
    { group: 'Tenants', label: 'Shop Co', value: 'shop' },
    { group: 'Tenants', label: 'team-b', value: 'team-b' },
    { group: 'Platform', label: 'krateo-system', value: 'krateo-system' },
    { group: 'Platform', label: 'kube-system', value: 'kube-system' },
    { group: 'Tenants', label: 'orders', value: 'orders' },
    { group: 'Tenants', label: 'wayne', value: 'wayne' },
    { group: 'Tenants', label: 'acme', value: 'acme' },
  ] }]
const nodeOf = (labels: object[] = LABELS) => (applyFieldConfig(SCHEMA, { optionLabels: labels })!.properties as Record<string, JSONSchema4>).ns

describe('option groups', () => {
  it('optionLabels writes the heading on the option', () => {
    expect(labelledOptionsOf(nodeOf())!.map((option) => option.group)).toEqual(['Tenants', 'Tenants', 'Platform', 'Platform', 'Tenants', 'Tenants', 'Tenants'])
  })

  it('a schema oneOf item carries it too', () => {
    const node: JSONSchema4 = { oneOf: [{ const: 'a', group: 'One', title: 'A' }, { const: 'b', title: 'B' }] as JSONSchema4[], type: 'string' }
    expect(labelledOptionsOf(node)).toEqual([{ group: 'One', label: 'A', value: 'a' }, { label: 'B', value: 'b' }])
  })

  it('groups the options by heading in the order the headings first appear; options with none stay above', () => {
    const grouped = groupedOptions([{ label: 'x', value: 'x' }, { group: 'B', label: 'b1', value: 'b1' }, { group: 'A', label: 'a1', value: 'a1' }, { group: 'B', label: 'b2', value: 'b2' }])
    expect(grouped).toEqual([{ label: 'x', value: 'x' }, { label: 'B', options: [{ group: 'B', label: 'b1', value: 'b1' }, { group: 'B', label: 'b2', value: 'b2' }] }, { label: 'A', options: [{ group: 'A', label: 'a1', value: 'a1' }] }])
  })

  it('CONTROL: with no group anywhere the list is the same list', () => {
    const options = [{ label: 'x', value: 'x' }, { label: 'y', value: 'y' }]
    expect(groupedOptions(options)).toBe(options)
  })
})

describe('Form: a Select with groups', () => {
  const open = async (labels: object[] = LABELS) => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData(SCHEMA, { optionLabels: labels as never })} />)
    fireEvent.mouseDown(await screen.findByRole('combobox'))
  }

  it('lists the options under their headings', async () => {
    await open()
    await waitFor(() => { expect(document.querySelectorAll('.ant-select-item-option').length).toBe(7) })
    const rows = [...document.querySelectorAll('.ant-select-item-group, .ant-select-item-option')].map((row) => row.textContent)
    expect(rows).toEqual(['Tenants', 'Shop Co', 'team-b', 'orders', 'wayne', 'acme', 'Platform', 'krateo-system', 'kube-system'])
  })

  it('CONTROL: without groups there are no headings', async () => {
    await open(LABELS.map((entry) => ({ ...entry, options: entry.options.map((option) => ({ label: option.label, value: option.value })) })))
    await waitFor(() => { expect(document.querySelectorAll('.ant-select-item-option').length).toBe(7) })
    expect(document.querySelectorAll('.ant-select-item-group')).toHaveLength(0)
  })
})
