// @vitest-environment jsdom
/**
 * Reset on a changed form asks first, in the page's own leave dialog, in its own words; on an unchanged form it just resets.
 * Losing input silently is the same harm whether the person leaves the form or empties it (utils/leaveGuard.ts askToReset).
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import LeaveGuard from '../../components/LeaveGuard'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
const insideDrawer = false

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: null, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ insideDrawer, setDrawerData: vi.fn() }),
}))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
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
beforeEach(() => { localStorage.clear() })
afterEach(() => { cleanup() })

const data = (): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  schema: { properties: { name: { title: 'Name', type: 'string' }, size: { title: 'Size', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
})

const mount = () => {
  const router = createMemoryRouter([{ element: <><Form resourcesRefs={{ items: [] }} uid='u' widgetData={data()} /><LeaveGuard /></>, path: '/new' }], { initialEntries: ['/new'] })
  return render(<RouterProvider router={router} />)
}
const name = (container: HTMLElement) => container.querySelector('input[id$="_name"]') as HTMLInputElement

describe('Reset', () => {
  it('on a changed form asks first, and keeps the values when the person keeps editing', async () => {
    const { container } = mount()
    fireEvent.change(name(container), { target: { value: 'orders-db' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await screen.findByText('Empty this form?')
    fireEvent.click(screen.getByRole('button', { name: 'Keep editing' }))
    await waitFor(() => { expect(screen.queryByRole('dialog')).toBeNull() })
    expect(name(container).value).toBe('orders-db')
  })

  it('on a changed form empties it once the person says so', async () => {
    const { container } = mount()
    fireEvent.change(name(container), { target: { value: 'orders-db' } })
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    await screen.findByText('Empty this form?')
    fireEvent.click(screen.getByRole('button', { name: 'Empty the form' }))
    await waitFor(() => { expect(name(container).value).toBe('') })
  })

  it('on an unchanged form just resets: no question', () => {
    const { container } = mount()
    fireEvent.click(screen.getByRole('button', { name: 'Reset' }))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(name(container).value).toBe('')
  })
})
