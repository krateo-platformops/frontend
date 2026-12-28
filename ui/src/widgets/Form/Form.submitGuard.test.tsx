// @vitest-environment jsdom
/**
 * A blocked submit sends nothing and opens no Review, whichever way it is asked for: only the button knew it was blocked, so the form's own submit
 * (Enter in a field, `form.requestSubmit()`) went through `onFinish` and wrote, or opened the Review of a write that cannot be sent.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

const setDrawerData = vi.fn()
const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
const agentDraft: Record<string, unknown> | null = null

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: agentDraft, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ close: undefined, footerSlot: null, insideDrawer: false, setDrawerData }),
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
  localStorage.clear()
})
afterEach(() => { cleanup() })

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  schema: { properties: { name: { title: 'Name', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  ...extra,
})

/** What Enter in a field and `form.requestSubmit()` do: the form's own submit event, not a click on the button. */
const submitTheForm = (): void => {
  const form = screen.getByLabelText('Name').closest('form')
  if (form === null) { throw new Error('no form') }
  fireEvent.submit(form)
}
const settle = () => new Promise<void>((resolve) => { setTimeout(resolve, 150) })

describe('Form submit guard', () => {
  it('control: an unblocked form submitted by its own submit event sends', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    submitTheForm()
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
  })

  it('submitDisabled: the form’s own submit sends nothing', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ submitDisabled: true })} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    submitTheForm()
    await settle()
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('control: review before submit, unblocked: the form’s own submit opens the Review', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ reviewBeforeSubmit: true })} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    submitTheForm()
    await waitFor(() => { expect(screen.queryByText('Review →')).toBeNull() })
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('submitDisabled with review before submit: nothing is sent; the Review opens, its send disabled', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ reviewBeforeSubmit: true, submitDisabled: true })} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    // The edit step's primary only opens the Review, which writes nothing (useSubmitGate.ts `reviewBlocked`).
    submitTheForm()
    await settle()
    expect(screen.queryByText('Review →')).toBeNull()
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('submitDisabledWhenPristine: nothing is sent while pristine, and it sends once a field changed', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ initialValues: { name: 'a' }, submitDisabledWhenPristine: true })} />)
    submitTheForm()
    await settle()
    expect(handleAction).not.toHaveBeenCalled()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'b' } })
    await waitFor(() => { expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Submit' }).disabled).toBe(false) })
    submitTheForm()
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
  })
})
