// @vitest-environment jsdom
/**
 * A closed choice with exactly one option that can be chosen is not asked: it is said as text, with its description under it, and the field holds the
 * value, which is what is posted. Two options, or one that is disabled, stay the Select they were.
 */

import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import type { JSONSchema4 } from 'json-schema'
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

const widgetData = (schema: object, extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { name: 'ada' },
  stringSchema: JSON.stringify(schema),
  submitActionId: 'submit',
  ...extra,
})

const SCHEMA = (values: string[]): JSONSchema4 => ({ properties: { ns: { enum: values, title: 'Namespace', type: 'string' } }, type: 'object' })
const ONE = [{ name: 'ns', options: [{ description: 'You can create this blueprint only here.', label: 'Shop Co · shop', value: 'shop' }] }]
const show = (values: string[], labels: object[]) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData(SCHEMA(values), { optionLabels: labels as never })} />)

describe('a choice with one option', () => {
  it('is said as text, not asked, and the value is what is posted', async () => {
    show(['shop'], ONE)
    await waitFor(() => { expect(screen.getByText('Shop Co · shop')).toBeTruthy() })
    expect(screen.getByText('You can create this blueprint only here.')).toBeTruthy()
    expect(screen.queryByRole('combobox')).toBeNull()
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    expect(handleAction.mock.calls[0][2]).toEqual({ ns: 'shop' })
  })

  it('CONTROL: two options are asked, in a Select', async () => {
    show(['shop', 'acme'], [{ name: 'ns', options: [{ label: 'Shop Co', value: 'shop' }, { label: 'Acme', value: 'acme' }] }])
    expect(await screen.findByRole('combobox')).toBeTruthy()
  })

  it('CONTROL: one option that is disabled stays a Select (nothing can be chosen)', async () => {
    show(['shop'], [{ name: 'ns', options: [{ disabled: true, disabledReason: 'No', label: 'Shop Co', value: 'shop' }] }])
    expect(await screen.findByRole('combobox')).toBeTruthy()
  })

  it('CONTROL: a choice with no option at all is a greyed Select, not one that opens to nothing', async () => {
    show([], [])
    const box = await screen.findByRole('combobox')
    expect((box as HTMLInputElement).disabled).toBe(true)
  })
})
