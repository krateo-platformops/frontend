// @vitest-environment jsdom
/**
 * `widgetData.notice`: what the schema's source could not carry, said above the fields — the
 * blueprint formdef sets it when it falls back to the CRD, which loses the authoring order of the
 * fields, so the form no longer degrades silently.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

let insideDrawer = false
let footerSlot: HTMLElement | null = null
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
  buttonConfig: { secondary: { label: 'Cancel' } },
  schema: { properties: { name: { title: 'Name', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  ...extra,
})

const submitButton = (): HTMLButtonElement => screen.getByRole('button', { name: 'Submit' })

/**
 * `widgetData.submitDisabled`: the primary button only; `disabled` already covers the fields, and
 * the form's notice says why the form cannot be submitted.
 */
describe('Form — submitDisabled', () => {
  it('true: the submit button is disabled, clicking does nothing, fields and Cancel stay usable', () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ notice: 'No namespace.', submitDisabled: true })} />)
    expect(submitButton().disabled).toBe(true)
    fireEvent.click(submitButton())
    expect(handleAction).not.toHaveBeenCalled()
    expect(screen.getByLabelText<HTMLInputElement>('Name').disabled).toBe(false)
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Cancel' }).disabled).toBe(false)
  })

  it('absent or false: the submit button is enabled and submits', async () => {
    for (const extra of [{}, { submitDisabled: false }]) {
      const { unmount } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData(extra)} />)
      expect(submitButton().disabled).toBe(false)
      unmount()
    }
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    fireEvent.click(submitButton())
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
  })
})

/**
 * With reviewBeforeSubmit the edit step's primary only opens the Review, which writes nothing: it
 * stays enabled, so the person can check what they entered; the Review's own button is the one
 * submitDisabled blocks (a wizard whose saving is not available yet, the Add new registry form).
 */
describe('Form — submitDisabled with reviewBeforeSubmit', () => {
  it('opens the Review, and disables only its send button', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ buttonConfig: { primary: { label: 'Add registry' }, secondary: { label: 'Cancel' } }, notices: [{ title: 'Adding registries is not available yet', type: 'info' }], reviewBeforeSubmit: true, submitDisabled: true })} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'team-charts' } })
    const review = screen.getByRole<HTMLButtonElement>('button', { name: 'Review →' })
    expect(review.disabled).toBe(false)
    fireEvent.click(review)
    const send = await screen.findByRole<HTMLButtonElement>('button', { name: 'Add registry' })
    expect(send.disabled).toBe(true)
    // The notice that says why is on the Review too, beside the disabled button.
    // (the edit step's copy stays mounted under display:none while the Review shows)
    const shown = screen.getAllByText('Adding registries is not available yet').filter((node) => !node.closest('[style*="display: none"]'))
    expect(shown).toHaveLength(1)
    fireEvent.click(send)
    expect(handleAction).not.toHaveBeenCalled()
  })
})

// Inside a drawer the buttons render in the drawer's footer: it must carry the same gate as the inline bar.
describe('Form — submitDisabled inside a drawer', () => {
  const footerSubmit = (): HTMLButtonElement | null => footerSlot?.querySelector<HTMLButtonElement>('button[type="submit"]') ?? null
  const openFooter = () => {
    insideDrawer = true
    footerSlot = document.body.appendChild(document.createElement('div'))
  }
  afterEach(() => {
    footerSlot?.remove()
    footerSlot = null
  })

  it('submitDisabled: true disables the footer submit', () => {
    openFooter()
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ submitDisabled: true })} />)
    expect(footerSubmit()?.disabled).toBe(true)
  })

  it('absent: the footer submit is enabled', () => {
    openFooter()
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    expect(footerSubmit()?.disabled).toBe(false)
  })

  it('submitDisabledWhenPristine: disabled while pristine, enabled once a field changes', async () => {
    openFooter()
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ initialValues: { name: 'a' }, submitDisabledWhenPristine: true })} />)
    expect(footerSubmit()?.disabled).toBe(true)
    cleanup()
    footerSlot?.remove()
    openFooter()
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ initialValues: { name: 'a' }, submitDisabledWhenPristine: true })} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    await waitFor(() => { expect(footerSubmit()?.disabled).toBe(false) })
  })
})
