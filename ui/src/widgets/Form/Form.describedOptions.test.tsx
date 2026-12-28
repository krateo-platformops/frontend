// @vitest-environment jsdom
/**
 * An option's `description` (a schema `oneOf` item) is shown and searched wherever the options are a Select: a single choice and a multi-select
 * both draw it as a second line under the title and match the search on the title AND the description; what is chosen shows the title only; an
 * option with no description looks exactly as before.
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

const widgetData = (schema: object): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: {},
  stringSchema: JSON.stringify(schema),
  submitActionId: 'submit',
})

const ITEMS = [
  { const: 'a', description: 'Webshop · prod', title: 'alpha' },
  { const: 'b', description: 'Database · staging', title: 'beta' },
  { const: 'c', title: 'gamma' },
  { const: 'd', description: 'Webshop · prod', title: 'delta' },
  { const: 'e', title: 'epsilon' },
  { const: 'f', title: 'zeta' },
  { const: 'g', title: 'eta' },
]
const VALUES = ITEMS.map((item) => item.const)
const SINGLE = { properties: { pick: { enum: VALUES, oneOf: ITEMS, title: 'Pick', type: 'string' } }, type: 'object' }
const MULTI = { properties: { pick: { items: { enum: VALUES, oneOf: ITEMS, type: 'string' }, title: 'Pick', type: 'array' } }, type: 'object' }

const open = async (schema: object) => {
  render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData(schema)} />)
  const box = await screen.findByRole('combobox')
  fireEvent.mouseDown(box)
  return box
}
const listed = () => [...document.querySelectorAll('.ant-select-item-option')].map((row) => row.textContent)

for (const [name, schema] of [['single choice', SINGLE], ['multi-select', MULTI]] as const) {
  describe(`Form: a ${name} whose options carry a description`, () => {
    it('draws the description as a second line under the title', async () => {
      await open(schema)
      await waitFor(() => { expect(listed()).toHaveLength(7) })
      expect(listed()).toEqual(['alphaWebshop · prod', 'betaDatabase · staging', 'gamma', 'deltaWebshop · prod', 'epsilon', 'zeta', 'eta'])
    })

    it('searches the description as well as the title', async () => {
      const box = await open(schema)
      fireEvent.change(box, { target: { value: 'webshop' } })
      await waitFor(() => { expect(listed()).toEqual(['alphaWebshop · prod', 'deltaWebshop · prod']) })
      fireEvent.change(box, { target: { value: 'STAGING' } })
      await waitFor(() => { expect(listed()).toEqual(['betaDatabase · staging']) })
      fireEvent.change(box, { target: { value: 'eps' } })
      await waitFor(() => { expect(listed()).toEqual(['epsilon']) })
    })

    it('shows only the title once it is chosen', async () => {
      await open(schema)
      await waitFor(() => { expect(listed()).toHaveLength(7) })
      fireEvent.click(document.querySelectorAll('.ant-select-item-option')[1])
      await waitFor(() => { expect(document.querySelector('.ant-select')?.textContent).toBe('beta') })
    })

    it('CONTROL: an option with no description is its title alone, with no second line', async () => {
      await open(schema)
      await waitFor(() => { expect(listed()).toHaveLength(7) })
      const gamma = [...document.querySelectorAll('.ant-select-item-option')].find((row) => row.textContent === 'gamma')!
      expect(gamma.querySelector('.ant-select-item-option-content')!.children).toHaveLength(0)
    })
  })
}

// ---------------------------------------------------------------- the tooltip, the bare enum, a disabled option, groups
const filler = [{ const: 'f1', title: 'f1' }, { const: 'f2', title: 'f2' }, { const: 'f3', title: 'f3' }, { const: 'f4', title: 'f4' }, { const: 'f5', title: 'f5' }]
const CASED = [{ const: 'a', description: 'Webshop · Prod', title: 'Alpha' }, ...filler, { const: 'z', title: 'Zed' }]
const casedSchema = (kind: 'single' | 'multi') => (kind === 'single'
  ? { properties: { pick: { enum: CASED.map((item) => item.const), oneOf: CASED, title: 'Pick', type: 'string' } }, type: 'object' }
  : { properties: { pick: { items: { enum: CASED.map((item) => item.const), oneOf: CASED, type: 'string' }, title: 'Pick', type: 'array' } }, type: 'object' })

for (const kind of ['single', 'multi'] as const) {
  describe(`Form: the tooltip of a ${kind === 'single' ? 'single choice' : 'multi-select'} says the words as written`, () => {
    it('the row says its title, and its second line the title and description, in their own spelling, never the lower-case search text', async () => {
      await open(casedSchema(kind))
      await waitFor(() => { expect(document.querySelectorAll('.ant-select-item-option').length).toBeGreaterThan(5) })
      const row = [...document.querySelectorAll('.ant-select-item-option')].find((each) => each.textContent?.startsWith('Alpha'))!
      expect(row.getAttribute('title')).toBe('Alpha')
      expect(row.querySelector('span[title]')?.getAttribute('title')).toBe('Alpha – Webshop · Prod')
    })

    it('the chosen entry says its title in its own spelling', async () => {
      await open(casedSchema(kind))
      await waitFor(() => { expect(document.querySelectorAll('.ant-select-item-option').length).toBeGreaterThan(5) })
      fireEvent.click([...document.querySelectorAll('.ant-select-item-option')].find((each) => each.textContent?.startsWith('Alpha'))!)
      await waitFor(() => { expect(document.querySelector('.ant-select')?.textContent).toBe('Alpha') })
      const chosen = [...document.querySelectorAll('.ant-select [title]')].map((each) => each.getAttribute('title'))
      expect(chosen.filter((title) => title && title.toLowerCase() === title && /alpha/i.test(title))).toEqual([])
      expect(chosen).toContain('Alpha')
    })
  })
}

describe('Form: a multi-select over a bare enum', () => {
  it('shows what is chosen, a string and a number alike, as its label', async () => {
    await open({ properties: { pick: { items: { enum: ['alpha', 2], type: ['string', 'number'] }, title: 'Pick', type: 'array' } }, type: 'object' })
    await waitFor(() => { expect(listed()).toEqual(['alpha', '2']) })
    fireEvent.click(document.querySelectorAll('.ant-select-item-option')[0])
    fireEvent.click(document.querySelectorAll('.ant-select-item-option')[1])
    await waitFor(() => { expect([...document.querySelectorAll('.ant-select-selection-item')].map((each) => each.textContent)).toEqual(['alpha', '2']) })
  })
})

describe('Form: a described option that cannot be chosen', () => {
  it('shows its description and its reason, both', async () => {
    const items = [{ const: 'p', description: 'For production', disabled: true, disabledReason: 'Needs the premium tier', title: 'Scale' }, ...filler, { const: 'z', title: 'Zed' }]
    await open({ properties: { pick: { enum: items.map((item) => item.const), oneOf: items, title: 'Pick', type: 'string' } }, type: 'object' })
    await waitFor(() => { expect(listed().length).toBeGreaterThan(5) })
    const row = listed().find((text) => text?.startsWith('Scale'))
    expect(row).toContain('For production')
    expect(row).toContain('Needs the premium tier')
  })
})

describe('Form: described options under headings', () => {
  it('a search for a description finds the entry inside its group', async () => {
    const items = [
      { const: 'a', description: 'Webshop · prod', group: 'Tenants', title: 'alpha' },
      { const: 'b', description: 'Database · staging', group: 'Tenants', title: 'beta' },
      { const: 'c', description: 'Webshop · prod', group: 'Platform', title: 'gamma' },
      ...filler.map((item) => ({ ...item, group: 'Platform' })),
    ]
    const box = await open({ properties: { pick: { enum: items.map((item) => item.const), oneOf: items, title: 'Pick', type: 'string' } }, type: 'object' })
    await waitFor(() => { expect(document.querySelectorAll('.ant-select-item-group').length).toBe(2) })
    fireEvent.change(box, { target: { value: 'staging' } })
    await waitFor(() => { expect(listed()).toEqual(['betaDatabase · staging']) })
    expect([...document.querySelectorAll('.ant-select-item-group')].map((each) => each.textContent)).toEqual(['Tenants'])
  })
})
