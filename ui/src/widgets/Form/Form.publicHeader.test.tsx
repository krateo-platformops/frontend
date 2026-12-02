// @vitest-environment jsdom
/**
 * Two things a public request form needs of the Form:
 *
 * - a field's header shows its schema key beside the title ("Name  instanceName", for a chart author)
 *   unless FieldKeysContext says no, which a public page does: a visitor would read it as a stray
 *   word ("What would you like to use it for? useCase");
 * - a submit refused by validation brings the first invalid field into view (antd's
 *   `scrollToFirstError`), instead of failing out of sight below the fold.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'
import { FieldKeysContext } from './fieldPresentation'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(() => Promise.resolve()), isActionLoading: false }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

const scrolled: Element[] = []
beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
afterEach(() => { cleanup(); scrolled.length = 0 })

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
  it('is shown by default, where the title says something else', () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
    expect(keys()).toContain('useCase')
  })

  it('is not shown when FieldKeysContext is false (a public page)', () => {
    render(<FieldKeysContext.Provider value={false}><Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} /></FieldKeysContext.Provider>)
    expect(screen.getByText('What would you like to use it for?')).toBeTruthy()
    expect(keys()).toEqual([])
  })
})

describe('a submit refused by validation', () => {
  it('scrolls the first invalid field into view, with its message', async () => {
    // jsdom has no layout: put the first field far below the fold, and see what scrolls for it.
    const rect = vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function rectOf(this: Element) {
      const below = this.id === 'fullName'
      return { bottom: below ? 5030 : 0, height: below ? 30 : 0, left: 0, right: below ? 300 : 0, top: below ? 5000 : 0, width: below ? 300 : 0, x: 0, y: below ? 5000 : 0, toJSON: () => ({}) }
    })
    const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined)
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} />)
    fireEvent.submit(document.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(document.querySelector('.ant-form-item-explain-error')).not.toBeNull() })
    await waitFor(() => { expect(scroll.mock.calls.length + scrolled.length).toBeGreaterThan(0) })
    rect.mockRestore()
  })
})
