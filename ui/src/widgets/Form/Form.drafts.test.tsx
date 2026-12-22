// @vitest-environment jsdom
/**
 * Drafts, leaving, success (mockup "Drafts, leaving, success"): a draft that comes back with the form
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

const KEY = 'K_draft__me__ns__orders'

const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  buttonConfig: { secondary: { label: 'Cancel', navigateTo: '/other' } },
  draftActionId: 'draft',
  initialValues: { __owner: 'me__ns__orders' },
  schema: { properties: { name: { title: 'Name', type: 'string' }, size: { title: 'Size', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  ...extra,
})

const mount = (data: FormWidgetData) => {
  const router = createMemoryRouter([
    { element: <><Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} /><Link to='/elsewhere'>Elsewhere</Link><LeaveGuard /></>, path: '/new' },
    { element: <p>Other page</p>, path: '/other' },
    { element: <p>Elsewhere page</p>, path: '/elsewhere' },
  ], { initialEntries: ['/new'] })
  const view = render(<RouterProvider router={router} />)
  return { ...view, router }
}

const input = (container: HTMLElement, id: string) => container.querySelector(`input#${id}`) as HTMLInputElement
const type = (container: HTMLElement, id: string, value: string) => { fireEvent.change(input(container, id), { target: { value } }) }
const dialog = () => screen.queryByRole('dialog')

describe('a restored draft', () => {
  const at = new Date()
  at.setHours(9, 12, 0, 0)

  it('is announced with its time, saying where it is kept', () => {
    localStorage.setItem(KEY, JSON.stringify({ name: 'orders-db' }))
    localStorage.setItem(`K_draft_at__me__ns__orders`, String(at.getTime()))
    const { container } = mount(widgetData())
    const notice = container.querySelector('[data-form-restored-draft]')
    expect(notice?.textContent).toContain('Restored your draft from today, ')
    expect(notice?.textContent).toContain('It’s saved in this browser only.')
    expect(input(container, 'name').value).toBe('orders-db')
  })

  it('is announced without a time when it was kept before the time was recorded', () => {
    localStorage.setItem(KEY, JSON.stringify({ name: 'orders-db' }))
    const { container } = mount(widgetData())
    expect(container.querySelector('[data-form-restored-draft]')?.textContent).toContain('Restored your draft. ')
  })

  it('is not announced when there is none', () => {
    const { container } = mount(widgetData())
    expect(container.querySelector('[data-form-restored-draft]')).toBeNull()
  })

  it('is dropped by Discard draft: removed from the browser, and the form is as it opens without it', async () => {
    localStorage.setItem(KEY, JSON.stringify({ name: 'orders-db' }))
    localStorage.setItem('K_draft_at__me__ns__orders', String(at.getTime()))
    const { container } = mount(widgetData())
    fireEvent.click(screen.getByText('Discard draft'))
    await waitFor(() => { expect(input(container, 'name').value).toBe('') })
    expect(container.querySelector('[data-form-restored-draft]')).toBeNull()
    expect(localStorage.getItem(KEY)).toBeNull()
    expect(localStorage.getItem('K_draft_at__me__ns__orders')).toBeNull()
  })

  it('does not count as an unsaved change: leaving is not asked about', async () => {
    localStorage.setItem(KEY, JSON.stringify({ name: 'orders-db' }))
    const { router } = mount(widgetData())
    fireEvent.click(screen.getByText('Elsewhere'))
    await waitFor(() => { expect(router.state.location.pathname).toBe('/elsewhere') })
    expect(dialog()).toBeNull()
  })
})

describe('keeping a draft', () => {
  it('records when, and says it beside the buttons', () => {
    const { container } = mount(widgetData())
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Save draft'))
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toMatchObject({ name: 'orders-db' })
    expect(Number(localStorage.getItem('K_draft_at__me__ns__orders'))).toBeGreaterThan(0)
    expect(container.querySelector('[data-form-draft-status]')?.textContent).toMatch(/^Draft saved \d/)
    type(container, 'name', 'orders-db-2')
    expect(container.querySelector('[data-form-draft-status]')?.textContent).toMatch(/^Unsaved changes · draft saved \d/)
  })
})

describe('leaving a form that holds changes', () => {
  it('lets Cancel through when nothing was changed', async () => {
    const { router } = mount(widgetData())
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => { expect(router.state.location.pathname).toBe('/other') })
    expect(dialog()).toBeNull()
  })

  it('asks on Cancel, naming what is created and how many values changed; Keep editing stays', async () => {
    const { container, router } = mount(widgetData())
    type(container, 'name', 'orders-db')
    type(container, 'size', '20Gi')
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
    expect(screen.getByText('Leave without creating orders-db?')).toBeTruthy()
    expect(dialog()?.textContent).toContain('You’ve changed 2 values.')
    fireEvent.click(screen.getByText('Keep editing'))
    await waitFor(() => { expect(dialog()).toBeNull() })
    expect(router.state.location.pathname).toBe('/new')
    expect(input(container, 'name').value).toBe('orders-db')
  })

  it('Discard and leave goes, keeping nothing', async () => {
    const { container, router } = mount(widgetData())
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
    fireEvent.click(screen.getByText('Discard and leave'))
    await waitFor(() => { expect(router.state.location.pathname).toBe('/other') })
    expect(localStorage.getItem(KEY)).toBeNull()
  })

  it('Save draft and leave keeps the draft, then goes', async () => {
    const { container, router } = mount(widgetData())
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
    fireEvent.click(screen.getByText('Save draft and leave'))
    await waitFor(() => { expect(router.state.location.pathname).toBe('/other') })
    expect(JSON.parse(localStorage.getItem(KEY) ?? '{}')).toMatchObject({ name: 'orders-db' })
  })

  it('asks on any in-app navigation, not only Cancel', async () => {
    const { container, router } = mount(widgetData())
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Elsewhere'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
    expect(router.state.location.pathname).toBe('/new')
  })

  it('offers no draft when the form has none to keep', async () => {
    const { container } = mount(widgetData({ draftActionId: undefined }))
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
    expect(screen.queryByText('Save draft and leave')).toBeNull()
    expect(dialog()?.textContent).toContain('Leaving discards it.')
  })

  it('does not ask once the write was accepted', async () => {
    handleAction.mockImplementationOnce(acceptWrite)
    localStorage.setItem(KEY, JSON.stringify({ name: 'older' }))
    const { container, router } = mount(widgetData())
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Submit'))
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    expect(localStorage.getItem(KEY)).toBeNull()
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => { expect(router.state.location.pathname).toBe('/other') })
    expect(dialog()).toBeNull()
  })

  it('asks again for what is changed after a write was accepted', async () => {
    handleAction.mockImplementationOnce(acceptWrite)
    const { container } = mount(widgetData())
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Submit'))
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    type(container, 'name', 'orders-db-2')
    fireEvent.click(screen.getByText('Cancel'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
  })

  it('arms the browser prompt for closing the tab only while changes are held', () => {
    const { container } = mount(widgetData())
    const closing = () => {
      const event = new Event('beforeunload', { cancelable: true })
      window.dispatchEvent(event)
      return event.defaultPrevented
    }
    expect(closing()).toBe(false)
    type(container, 'name', 'orders-db')
    expect(closing()).toBe(true)
  })
})

describe('a form in a drawer', () => {
  it('has its close asked about when it holds changes, and not otherwise', async () => {
    insideDrawer = true
    const { container } = mount(widgetData())
    const close = vi.fn()
    expect(askToLeave('drawer', close)).toBe(false)
    type(container, 'name', 'orders-db')
    let asked = false
    act(() => { asked = askToLeave('drawer', close) })
    expect(asked).toBe(true)
    await waitFor(() => { expect(dialog()).not.toBeNull() })
    expect(close).not.toHaveBeenCalled()
    fireEvent.click(screen.getByText('Discard and leave'))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('is not part of leaving the page: the drawer outlives a route change', async () => {
    insideDrawer = true
    const { container, router } = mount(widgetData())
    type(container, 'name', 'orders-db')
    fireEvent.click(screen.getByText('Elsewhere'))
    await waitFor(() => { expect(router.state.location.pathname).toBe('/elsewhere') })
    expect(dialog()).toBeNull()
  })
})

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
    fireEvent.click(screen.getByText('Submit'))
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
    fireEvent.click(screen.getByText('Submit'))
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    fireEvent.click(screen.getByText('Elsewhere'))
    await waitFor(() => { expect(dialog()).not.toBeNull() })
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
