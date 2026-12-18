// @vitest-environment jsdom
/**
 * `widgetData.preview`: a sentence under the fields that follows what is typed.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

let insideDrawer = false
const footerSlot: HTMLElement | null = null
const setDrawerData = vi.fn()
const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
let agentDraft: Record<string, unknown> | null = null

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: agentDraft, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ close: undefined, footerSlot, insideDrawer, setDrawerData }),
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
  setDrawerData.mockClear()
  insideDrawer = false
  agentDraft = null
  localStorage.clear()
})
afterEach(() => { cleanup() })

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  preview: { sentence: 'Fires when {service} has more than {threshold, plural, one {# error} other {# errors}}' },
  schema: { properties: { service: { title: 'Service', type: 'string' }, threshold: { title: 'Threshold', type: 'number' } }, type: 'object' },
  submitActionId: 'submit',
  ...extra,
})

const sentence = () => document.querySelector('[data-form-preview]')?.textContent

describe('Form preview', () => {
  it('says the placeholder first, then follows what is typed', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    await waitFor(() => { expect(sentence()).toBe('Fires when … has more than …') })
    fireEvent.change(screen.getByLabelText('Service'), { target: { value: 'checkout' } })
    fireEvent.change(screen.getByLabelText('Threshold'), { target: { value: '5' } })
    await waitFor(() => { expect(sentence()).toBe('Fires when checkout has more than 5 errors') })
    fireEvent.change(screen.getByLabelText('Threshold'), { target: { value: '1' } })
    await waitFor(() => { expect(sentence()).toBe('Fires when checkout has more than 1 error') })
  })

  it('whenComplete: no sentence until every field it uses has a value, then the whole one', async () => {
    const sentenceText = 'Fires when {service} has more than {threshold, plural, one {# error} other {# errors}}'
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ preview: { sentence: sentenceText, whenComplete: true } })} />)
    await screen.findByLabelText('Service')
    expect(sentence()).toBeUndefined()
    fireEvent.change(screen.getByLabelText('Service'), { target: { value: 'checkout' } })
    await waitFor(() => { expect(screen.getByLabelText('Service')).toHaveProperty('value', 'checkout') })
    expect(sentence()).toBeUndefined()
    fireEvent.change(screen.getByLabelText('Threshold'), { target: { value: '5' } })
    await waitFor(() => { expect(sentence()).toBe('Fires when checkout has more than 5 errors') })
    fireEvent.change(screen.getByLabelText('Service'), { target: { value: '' } })
    await waitFor(() => { expect(sentence()).toBeUndefined() })
  })

  it('CONTROL: without preview there is no sentence', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ preview: undefined })} />)
    fireEvent.change(screen.getByLabelText('Service'), { target: { value: 'checkout' } })
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(sentence()).toBeUndefined()
  })
})
