// @vitest-environment jsdom
/**
 * A form composed of input widgets, each with a `defaultValue` of its own: the defaults are the form's, not the person's. Leaving it
 * untouched asks nothing (#1546), and once it created something it starts again with them (#1528).
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { type ComponentType, useEffect, useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { dirtyEntries } from '../../utils/leaveGuard'
import Input from '../Input/Input'
import InputNumber from '../InputNumber/InputNumber'

import Form from './Form'

const state = vi.hoisted(() => ({
  controls: {} as Record<string, () => React.ReactNode>,
  handleAction: vi.fn((..._args: unknown[]) => Promise.resolve()),
}))

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: state.handleAction, isActionLoading: false }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: ({ widgetEndpoint }: { widgetEndpoint: string }) => state.controls[widgetEndpoint]() }))
vi.mock('react-router', () => ({ useLocation: () => ({ pathname: '/', search: '' }), useNavigate: () => vi.fn(), useSearchParams: () => [new URLSearchParams(), vi.fn()] }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
  window.HTMLElement.prototype.scrollIntoView = noop
})
beforeEach(() => {
  state.handleAction.mockClear()
  state.controls = {}
  localStorage.clear()
})
afterEach(() => { cleanup() })

/**
 * A control of its own in a composed form, drawn by the real widget once its own read answered: after the form has drawn, as on a page,
 * where each input widget is a resource of its own.
 */
const control = (Widget: ComponentType<never>, widgetData: Record<string, unknown>) => {
  const Drawn = Widget as unknown as ComponentType<Record<string, unknown>>
  const Late = () => {
    const [read, setRead] = useState(false)
    useEffect(() => {
      const timer = setTimeout(() => { setRead(true) }, 20)
      return () => { clearTimeout(timer) }
    }, [])
    return read ? <Drawn resourcesRefs={{ items: [] }} uid={`uid-${widgetData.name as string}`} widgetData={widgetData} /> : null
  }
  state.controls[widgetData.name as string] = () => <Late />
}
const field = (container: HTMLElement, name: string) => container.querySelector<HTMLInputElement>(`input[id$="__${name}"]`)!
const settle = () => new Promise((resolve) => { setTimeout(resolve, 60) })

const open = () => {
  control(Input, { defaultValue: 'payments', label: 'Owner', name: 'owner' })
  control(InputNumber, { defaultValue: 25, label: 'Traffic', name: 'traffic' })
  return render(
    <Form
      resourcesRefs={{ items: [
        { allowed: true, id: 'owner', path: 'owner', payload: {}, verb: 'GET' },
        { allowed: true, id: 'traffic', path: 'traffic', payload: {}, verb: 'GET' },
        { allowed: true, id: 'target', path: '/call', payload: {}, verb: 'POST' },
      ] }}
      uid='u'
      widgetData={{
        actions: { rest: [{ headers: [], id: 'create', resourceRefId: 'target', type: 'rest' }] },
        buttonConfig: { primary: { label: 'Create' } },
        items: [{ resourceRefId: 'owner' }, { resourceRefId: 'traffic' }],
        submitActionId: 'create',
      }}
    />,
  )
}

// The write is accepted: handleAction's last argument is the Form's `onSucceeded`.
const acceptWrite = (...args: unknown[]) => {
  const [, , , , , , , , , , , , onSucceeded] = args
  if (typeof onSucceeded === 'function') { (onSucceeded as () => void)() }
  return Promise.resolve()
}
const create = async (container: HTMLElement) => {
  state.handleAction.mockImplementationOnce(acceptWrite)
  const before = state.handleAction.mock.calls.length
  fireEvent.submit(container.querySelector('form')!)
  await waitFor(() => { expect(state.handleAction).toHaveBeenCalledTimes(before + 1) })
  return state.handleAction.mock.calls[before]?.[2]
}

describe('a composed form with control defaults', () => {
  it('holds nothing to lose while nobody touched it: leaving asks nothing (#1546)', async () => {
    const { container } = open()
    await waitFor(() => { expect(field(container, 'owner').value).toBe('payments') })
    await settle()
    expect(dirtyEntries('page')).toEqual([])
  })

  it('CONTROL: a value the person changed is one to lose', async () => {
    const { container } = open()
    await waitFor(() => { expect(field(container, 'owner').value).toBe('payments') })
    fireEvent.change(field(container, 'owner'), { target: { value: 'billing' } })
    await waitFor(() => { expect(dirtyEntries('page').map((entry) => entry.changed())).toEqual([1]) })
  })

  it('starts again with its defaults once it created something, and sends them again (#1528)', async () => {
    const { container } = open()
    await waitFor(() => { expect(field(container, 'owner').value).toBe('payments') })
    expect(await create(container)).toEqual({ owner: 'payments', traffic: 25 })
    await settle()
    expect(field(container, 'owner').value).toBe('payments')
    expect(field(container, 'traffic').value).toBe('25')
    expect(await create(container)).toEqual({ owner: 'payments', traffic: 25 })
  })

  it('starts again with the default, not with what was typed and sent', async () => {
    const { container } = open()
    await waitFor(() => { expect(field(container, 'owner').value).toBe('payments') })
    fireEvent.change(field(container, 'owner'), { target: { value: 'billing' } })
    expect(await create(container)).toEqual({ owner: 'billing', traffic: 25 })
    await waitFor(() => { expect(field(container, 'owner').value).toBe('payments') })
  })
})
