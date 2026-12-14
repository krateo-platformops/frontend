// @vitest-environment jsdom
/**
 * `widgetData.unsavedChangesBar`: the action bar that appears once a value differs from what the form
 * opened with, says how many and which, and offers Discard and Save.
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
  buttonConfig: { primary: { label: 'Save theme' } },
  initialValues: { colour: '#9E00FF', text: '#141414' },
  schema: { properties: { colour: { title: 'Primary colour', type: 'string' }, text: { title: 'Text', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  ...extra,
})

const type = (label: string, value: string) => { fireEvent.change(screen.getByLabelText(label), { target: { value } }) }

describe('Form — unsavedChangesBar', () => {
  it('shows nothing while nothing differs, then the count and the names, and Save submits', async () => {
    render(<Form resourcesRefs={{ items: [{ id: 'ref', path: '/x', verb: 'POST' }] } as never} uid='u' widgetData={widgetData({ unsavedChangesBar: true })} />)
    expect(document.querySelector('[data-form-unsaved-bar]')).toBeNull()
    expect(screen.queryByRole('button', { name: 'Save theme' })).toBeNull()
    type('Primary colour', '#112233')
    type('Text', '#000000')
    await waitFor(() => { expect(screen.getByText('2 unsaved changes')).toBeTruthy() })
    expect(screen.getByText('Primary colour, Text')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Save theme' }))
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
  })

  it('Discard puts every value back and the bar goes', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ unsavedChangesBar: true })} />)
    type('Text', '#ffffff')
    await waitFor(() => { expect(screen.getByText('1 unsaved change')).toBeTruthy() })
    fireEvent.click(screen.getByRole('button', { name: 'Discard changes' }))
    await waitFor(() => { expect(document.querySelector('[data-form-unsaved-bar]')).toBeNull() })
    expect(screen.getByLabelText<HTMLInputElement>('Text').value).toBe('#141414')
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('absent: the ordinary action bar stays, with no bar of unsaved changes', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    expect(screen.getByRole('button', { name: 'Save theme' })).toBeTruthy()
    type('Text', '#ffffff')
    await new Promise((resolve) => { setTimeout(resolve, 20) })
    expect(document.querySelector('[data-form-unsaved-bar]')).toBeNull()
  })
})
