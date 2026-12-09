// @vitest-environment jsdom
/**
 * What a public request form needs of the Form (the refused-submit scroll is e2e/publicScroll.spec.ts: jsdom has no layout):
 *
 * - a field's header shows its schema key beside the title ("Name  instanceName", for a chart author)
 *   unless FieldKeysContext says no, which a public page does: a visitor would read it as a stray
 *   word ("What would you like to use it for? useCase");
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { FieldKeysContext, ShowKeysContext } from './fieldPresentation'
import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(() => Promise.resolve()), isActionLoading: false }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const data: FormWidgetData = {
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  schema: {
    type: 'object',
    required: ['fullName', 'email'],
    properties: {
      fullName: { title: 'Full name', type: 'string' },
      email: { title: 'Email', type: 'string' },
      useCase: { title: 'What would you like to use it for?', type: 'string' },
    },
  },
  submitActionId: 'submit',
}
/* eslint-enable sort-keys/sort-keys-fix */

const keys = () => [...document.querySelectorAll('[class*="fieldKey"]')].map((node) => node.textContent)

describe('the key beside a field title', () => {
  it('is not shown by default: the keys come on with Show keys', () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
    expect(keys()).toEqual([])
  })

  it('is shown, where the title says something else, once the keys are on', () => {
    render(<ShowKeysContext.Provider value><Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} /></ShowKeysContext.Provider>)
    expect(keys()).toContain('useCase')
  })

  it('is not shown when FieldKeysContext is false (a public page)', () => {
    render(<FieldKeysContext.Provider value={false}><ShowKeysContext.Provider value><Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} /></ShowKeysContext.Provider></FieldKeysContext.Provider>)
    expect(screen.getByText('What would you like to use it for?')).toBeTruthy()
    expect(keys()).toEqual([])
  })
})
