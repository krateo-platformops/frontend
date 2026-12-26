// @vitest-environment jsdom
/**
 * The form after a write was accepted (companion of Form.drafts.test.tsx, same set-up; split off to keep both files short). Drafts, leaving, success (mockup "Drafts, leaving, success"): a draft that comes back with the form
 * is announced with its time and can be discarded; leaving a form that holds changes asks first, in
 * the page's own dialog, from the Cancel button, an in-app navigation and a drawer's close; and
 * nothing is asked once the write has been accepted or when nothing was changed.
 *
 * The router is the real one (a memory data router), so Cancel and the blocker are the app's own.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { createMemoryRouter, Link, RouterProvider } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import LeaveGuard from '../../components/LeaveGuard'
import { askToLeave } from '../../utils/leaveGuard'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
let insideDrawer = false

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
beforeEach(() => {
  handleAction.mockClear()
  insideDrawer = false
  localStorage.clear()
})
afterEach(() => { cleanup() })

// The write is accepted: handleAction's last argument is the Form's `onSucceeded`.
const acceptWrite = (...args: unknown[]) => {
  const [, , , , , , , , , , , , onSucceeded] = args
  if (typeof onSucceeded === 'function') { (onSucceeded as () => void)() }
  return Promise.resolve()
}

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  buttonConfig: { secondary: { label: 'Cancel', navigateTo: '/other' } },
  draftActionId: 'draft',
  initialValues: { __owner: 'me__ns__orders' },
  schema: { properties: { name: { title: 'Name', type: 'string' }, size: { title: 'Size', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  ...extra,
})

const input = (container: HTMLElement, id: string) => container.querySelector(`input[id$="__${id}"]`) as HTMLInputElement
const type = (container: HTMLElement, id: string, value: string) => { fireEvent.change(input(container, id), { target: { value } }) }
const dialog = () => screen.queryByRole('dialog')

/**
 * After a write was accepted the form starts again: the next answer re-seeds its starting values (useOpenedWrite). That
 * re-seed is not the person's edit, and what was just sent is nothing that could be lost. The page that installs a
 * blueprint asked "Leave without creating?" right after it had created it, because the re-seeded (empty) fields were
 * compared with the values that were sent.
 */
describe('after a write was accepted and the form starts again', () => {
  // The widget's answer is read again, with the form's starting values as the next answer has them (the fields empty again).
  const Host = ({ later }: { later: FormWidgetData }) => {
    const [data, setData] = useState(widgetData({ initialValues: { __owner: 'me__ns__orders', size: 'small' } }))
    return <><Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} /><button onClick={() => { setData(later) }} type='button'>Read again</button></>
  }
  const mountAgain = () => {
    const later = widgetData({ initialValues: { __owner: 'me__ns__orders', size: '' } })
    const router = createMemoryRouter([
      { element: <><Host later={later} /><Link to='/elsewhere'>Elsewhere</Link><LeaveGuard /></>, path: '/new' },
      { element: <p>Elsewhere page</p>, path: '/elsewhere' },
    ], { initialEntries: ['/new'] })
    const view = render(<RouterProvider router={router} />)
    return { ...view, router }
  }
  const send = async (container: HTMLElement) => {
    handleAction.mockImplementationOnce(acceptWrite)
    type(container, 'size', 'large')
    // In a drawer the submit button is in the drawer's header, not in the form: the form is submitted itself.
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    fireEvent.click(screen.getByText('Read again'))
    await waitFor(() => { expect(input(container, 'size').value).toBe('') })
  }

  it('does not ask on leaving', async () => {
    const { container, router } = mountAgain()
    await send(container)
    fireEvent.click(screen.getByText('Elsewhere'))
    await waitFor(() => { expect(router.state.location.pathname).toBe('/elsewhere') })
    expect(dialog()).toBeNull()
  })

  it('does not arm the browser prompt for closing the tab', async () => {
    const { container } = mountAgain()
    await send(container)
    const event = new Event('beforeunload', { cancelable: true })
    window.dispatchEvent(event)
    expect(event.defaultPrevented).toBe(false)
  })

  it('asks again, for the one value changed, once the person types', async () => {
    const { container } = mountAgain()
    await send(container)
    type(container, 'size', 'medium')
    fireEvent.click(screen.getByText('Elsewhere'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
    expect(dialog()?.textContent).toContain('changed 1 value')
  })

  it('CONTROL: a write that failed keeps what was typed, and leaving asks', async () => {
    const { container } = mountAgain()
    type(container, 'size', 'large')
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    fireEvent.click(screen.getByText('Elsewhere'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
  })

  it('a write that was refused and then the page reads again (a stop on a conflict): what was typed stays', async () => {
    const { container } = mountAgain()
    type(container, 'size', 'large')
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    fireEvent.click(screen.getByText('Read again'))
    await act(async () => { await Promise.resolve() })
    expect(input(container, 'size').value).toBe('large')
  })

  it('in a drawer: closing is not asked about either', async () => {
    insideDrawer = true
    const { container } = mountAgain()
    await send(container)
    const close = vi.fn()
    let asked = true
    act(() => { asked = askToLeave('drawer', close) })
    expect(asked).toBe(false)
  })
})
