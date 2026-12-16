// @vitest-environment jsdom
/**
 * `typedConfirmation` while the data blocks the submit (`submitDisabledByData`): nothing the person types can unblock it,
 * so the input is not drawn; it comes back, empty, when the submit is allowed. `submitDisabledWhenPristine` keeps it.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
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

const data = (extra: Partial<FormWidgetData>): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  buttonConfig: { primary: { label: 'Delete cluster' } },
  initialValues: { name: 'ada' },
  schema: { properties: { name: { title: 'Name', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  typedConfirmation: { prompt: 'Type the cluster name to confirm', text: 'prod-1' },
  ...extra,
})
const ui = (extra: Partial<FormWidgetData>) => <Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(extra)} />
const input = () => screen.queryByLabelText<HTMLInputElement>(/Type the cluster name to confirm/)
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Delete cluster' })

describe('Form: typedConfirmation while the data blocks the submit', () => {
  it('does not ask to type the name while submitDisabledByData is true, and keeps the button disabled and danger', () => {
    render(ui({ submitDisabled: true }))
    expect(input()).toBeNull()
    expect(button().disabled).toBe(true)
    expect(button().className).toContain('ant-btn-dangerous')
  })

  it('CONTROL: the data allowing the submit asks, and the button waits for the text', () => {
    render(ui({ submitDisabled: false }))
    expect(input()).not.toBeNull()
    expect(button().disabled).toBe(true)
    fireEvent.change(input() as HTMLInputElement, { target: { value: 'prod-1' } })
    expect(button().disabled).toBe(false)
  })

  it('asks again, with nothing typed, as soon as the submit is allowed', () => {
    const { rerender } = render(ui({ submitDisabled: false }))
    fireEvent.change(input() as HTMLInputElement, { target: { value: 'prod-1' } })
    expect(button().disabled).toBe(false)
    rerender(ui({ submitDisabled: true }))
    expect(input()).toBeNull()
    rerender(ui({ submitDisabled: false }))
    expect(input()?.value).toBe('')
    expect(button().disabled).toBe(true)
  })

  it('submitDisabledWhenPristine keeps the input: editing unblocks it', () => {
    render(ui({ submitDisabledWhenPristine: true }))
    expect(input()).not.toBeNull()
  })
})
