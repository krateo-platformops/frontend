// @vitest-environment jsdom
/**
 * `optionLabels`: a closed choice shows words for its values and still posts the raw value.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { JSONSchema4 } from 'json-schema'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

import { applyFieldConfig } from './fieldConfig'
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

const SCHEMA: JSONSchema4 = { properties: { target: { enum: ['hub', 'eu-1', 'us-1'], title: 'Target', type: 'string' } }, type: 'object' }
const LABELS = [{ name: 'target', options: [{ label: 'This platform (hub)', value: 'hub' }, { label: 'Europe', value: 'eu-1' }] }]

describe('applyFieldConfig: optionLabels', () => {
  it('writes labelled options beside the enum, naming the same values; a value with no label shows itself', () => {
    const root = applyFieldConfig(SCHEMA, { optionLabels: LABELS })!
    const node = root.properties!.target
    expect(node.enum).toEqual(['hub', 'eu-1', 'us-1'])
    expect(node.oneOf).toEqual([{ const: 'hub', title: 'This platform (hub)' }, { const: 'eu-1', title: 'Europe' }, { const: 'us-1', title: 'us-1' }])
  })

  it('ignores a label for a value the enum does not list, and does not change the input schema', () => {
    const root = applyFieldConfig(SCHEMA, { optionLabels: [{ name: 'target', options: [{ label: 'Elsewhere', value: 'nowhere' }, { label: 'Europe', value: 'eu-1' }] }] })!
    expect((root.properties!.target.oneOf as Array<{ const: string }>).map((option) => option.const)).toEqual(['hub', 'eu-1', 'us-1'])
    expect((SCHEMA.properties?.target as { oneOf?: unknown }).oneOf).toBeUndefined()
  })

  it('CONTROL: skips a field that is not a string enum, one that already has its own oneOf, and an entry with no usable label', () => {
    const schema: JSONSchema4 = { properties: { free: { type: 'string' }, n: { enum: [1, 2], type: 'integer' }, own: { enum: ['a'], oneOf: [{ const: 'a', title: 'Mine' }], type: 'string' }, target: SCHEMA.properties!.target }, type: 'object' }
    const root = applyFieldConfig(schema, { optionLabels: [{ name: 'n', options: [{ label: 'One', value: '1' }] }, { name: 'own', options: [{ label: 'Theirs', value: 'a' }] }, { name: 'free', options: [{ label: 'X', value: 'x' }] }, { name: 'target', options: [{ label: '', value: 'hub' }] }, { name: 'missing', options: [] }] })!
    expect(root.properties!.n.oneOf).toBeUndefined()
    expect(root.properties!.own.oneOf).toEqual([{ const: 'a', title: 'Mine' }])
    expect(root.properties!.free.oneOf).toBeUndefined()
    expect(root.properties!.target.oneOf).toBeUndefined()
  })

  it('reads in the viewer\'s language through the catalog key, English as the fallback', async () => {
    i18n.addResourceBundle('en', 'translation', { 'test.labels.hub': 'This platform (hub)' }, true, true)
    i18n.addResourceBundle('it', 'translation', { 'test.labels.hub': 'Questa piattaforma (hub)' }, true, true)
    const data = { optionLabels: [{ name: 'target', options: [{ label: 'This platform (hub)', labelKey: 'test.labels.hub', value: 'hub' }] }] }
    await setLocale('it')
    expect(applyFieldConfig(SCHEMA, resolveMessageKeys(data))!.properties!.target.oneOf).toContainEqual({ const: 'hub', title: 'Questa piattaforma (hub)' })
    await setLocale('en')
    expect(applyFieldConfig(SCHEMA, resolveMessageKeys(data))!.properties!.target.oneOf).toContainEqual({ const: 'hub', title: 'This platform (hub)' })
  })
})

describe('optionLabels on an array of enum strings (a multi-select)', () => {
  const ARRAY: JSONSchema4 = { properties: { clusters: { items: { enum: ['hub', 'eu-1'], type: 'string' }, title: 'Target clusters', type: 'array' } }, type: 'object' }

  it('labels the items, and leaves the array and its enum as they were', () => {
    const root = applyFieldConfig(ARRAY, { optionLabels: [{ name: 'clusters', options: [{ label: 'This platform (hub)', value: 'hub' }] }] })!
    const items = root.properties!.clusters.items as JSONSchema4
    expect(items.enum).toEqual(['hub', 'eu-1'])
    expect(items.oneOf).toEqual([{ const: 'hub', title: 'This platform (hub)' }, { const: 'eu-1', title: 'eu-1' }])
    expect(root.properties!.clusters.oneOf).toBeUndefined()
  })

  it('a name ending in .items names the same items', () => {
    const root = applyFieldConfig(ARRAY, { optionLabels: [{ name: 'clusters.items', options: [{ label: 'This platform (hub)', value: 'hub' }] }] })!
    expect((root.properties!.clusters.items as JSONSchema4).oneOf).toContainEqual({ const: 'hub', title: 'This platform (hub)' })
  })

  it('the multi-select shows the label for a chosen value and posts the raw value', async () => {
    renderForm(widgetData(ARRAY, { initialValues: { clusters: ['hub'] }, optionLabels: [{ name: 'clusters', options: [{ label: 'This platform (hub)', value: 'hub' }] }] }))
    await waitFor(() => { expect(screen.getByText('This platform (hub)')).toBeTruthy() })
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    expect(handleAction.mock.calls[0][2]).toEqual({ clusters: ['hub'] })
  })

  it('CONTROL: without optionLabels the multi-select shows the raw value', async () => {
    renderForm(widgetData(ARRAY, { initialValues: { clusters: ['hub'] } }))
    await waitFor(() => { expect(screen.getByText('hub')).toBeTruthy() })
  })
})

describe('Form: optionLabels', () => {
  const data = (extra: Partial<FormWidgetData> = {}) => widgetData(SCHEMA, { initialValues: { target: 'hub' }, optionLabels: LABELS, ...extra })

  it('shows the label for the chosen value and posts the raw value', async () => {
    renderForm(data())
    await waitFor(() => { expect(screen.getByText('This platform (hub)')).toBeTruthy() })
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    expect(handleAction.mock.calls[0][2]).toEqual({ target: 'hub' })
  })

  it('CONTROL: without optionLabels the raw value is shown', async () => {
    renderForm(data({ optionLabels: undefined }))
    await waitFor(() => { expect(screen.getByText('hub')).toBeTruthy() })
    expect(screen.queryByText('This platform (hub)')).toBeNull()
  })
})
