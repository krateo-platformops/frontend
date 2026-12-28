// @vitest-environment jsdom
/**
 * A property the schema marks `readOnly: true`: read, not changed, and still sent (readOnlyField.tsx).
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: null, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ close: undefined, footerSlot: null, insideDrawer: false, setDrawerData: vi.fn() }),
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
  localStorage.clear()
})
afterEach(() => { cleanup() })

const widgetData = (): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  buttonConfig: { secondary: { label: 'Cancel' } },
  initialValues: { fixed: 'locked-value', name: '' },
  schema: { properties: { fixed: { readOnly: true, title: 'Fixed', type: 'string' }, name: { title: 'Name', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
})

describe('Form: a readOnly field', () => {
  it('is drawn as its value, with no control to change it, and is submitted with its value', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    const shown = container.querySelector('[data-form-read-only]')
    expect(shown?.textContent).toBe('locked-value')
    expect(shown?.closest('.ant-form-item')?.querySelector('input')).toBeNull()
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    expect(handleAction.mock.calls[0]?.[2]).toEqual({ fixed: 'locked-value', name: 'x' })
  })
})
