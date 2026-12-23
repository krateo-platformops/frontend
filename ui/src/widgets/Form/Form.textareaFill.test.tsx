// @vitest-environment jsdom
/**
 * `textareas[].fill`: a TextArea that takes the height left in a drawer's body. Absent, the field is
 * drawn exactly as before. The sizes themselves are CSS (Form.module.css `.formFills`), which jsdom
 * does not lay out, so these pin the classes and the `rows` minimum the CSS reads.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

let insideDrawer = false
const footerSlot: HTMLElement | null = null

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(() => Promise.resolve()), isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: null, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ close: undefined, footerSlot, insideDrawer, setDrawerData: vi.fn() }),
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
afterEach(() => { cleanup() })

const data = (textareas: FormWidgetData['textareas']): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  schema: {
    properties: {
      body: { title: 'Body', type: 'string' },
      note: { title: 'Note', type: 'string' },
      subject: { title: 'Subject', type: 'string' },
    },
    type: 'object',
  },
  submitActionId: 'submit',
  textareas,
})

const renderForm = (textareas: FormWidgetData['textareas'], drawer: boolean) => {
  insideDrawer = drawer
  return render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(textareas)} />)
}
const itemOf = (container: HTMLElement, label: string) =>
  [...container.querySelectorAll('.ant-form-item')].find((each) => each.querySelector('label')?.textContent?.startsWith(label)) as HTMLElement
const areaOf = (container: HTMLElement, label: string) => itemOf(container, label).querySelector('textarea') as HTMLTextAreaElement
const fillClass = (element: Element | null) => /fill/i.test(element?.className ?? '')

describe('textareas fill', () => {
  it('absent: the TextArea has its rows and none of the fill layout, in a drawer or not', () => {
    for (const drawer of [true, false]) {
      const { container, unmount } = renderForm([{ name: 'body', rows: 6 }, { name: 'note' }], drawer)
      expect(areaOf(container, 'Body').getAttribute('rows')).toBe('6')
      expect(areaOf(container, 'Note').getAttribute('rows')).toBe('3')
      expect(container.innerHTML).not.toMatch(/fill/i)
      expect(areaOf(container, 'Body').style.getPropertyValue('--fill-rows')).toBe('')
      unmount()
    }
  })

  it('true, in a drawer: the form, its item and its TextArea carry the fill layout, and rows stays the minimum', () => {
    const { container } = renderForm([{ fill: true, name: 'body', rows: 6 }], true)
    const area = areaOf(container, 'Body')
    expect(area.getAttribute('rows')).toBe('6')
    expect(area.style.getPropertyValue('--fill-rows')).toBe('6')
    expect(fillClass(area)).toBe(true)
    expect(fillClass(itemOf(container, 'Body'))).toBe(true)
    expect(container.querySelector('[data-inside-drawer="true"]')?.className).toMatch(/formFills/)
    // the other fields keep their size
    expect(fillClass(itemOf(container, 'Subject'))).toBe(false)
    expect(itemOf(container, 'Subject').querySelector('input')).not.toBeNull()
  })

  it('true with no rows: the minimum is the default 3', () => {
    const { container } = renderForm([{ fill: true, name: 'body' }], true)
    expect(areaOf(container, 'Body').style.getPropertyValue('--fill-rows')).toBe('3')
  })

  it('two with fill: both carry it, so they share the height', () => {
    const { container } = renderForm([{ fill: true, name: 'body' }, { fill: true, name: 'note', rows: 2 }], true)
    expect(fillClass(itemOf(container, 'Body'))).toBe(true)
    expect(fillClass(itemOf(container, 'Note'))).toBe(true)
    expect(areaOf(container, 'Note').style.getPropertyValue('--fill-rows')).toBe('2')
  })

  it('true outside a drawer still renders, rows high, with no fill layout on the form', () => {
    const { container } = renderForm([{ fill: true, name: 'body', rows: 6 }], false)
    expect(areaOf(container, 'Body').getAttribute('rows')).toBe('6')
    expect(container.querySelector('[data-inside-drawer="false"]')?.className).not.toMatch(/formFills/)
  })
})
