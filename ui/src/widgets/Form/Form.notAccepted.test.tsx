// @vitest-environment jsdom
/**
 * A submit that is not accepted (the confirmation cancelled, the write refused) leaves the form as the person left it, also
 * when a newer answer of the widget arrives afterwards: what was typed stays until it is saved or discarded by them.
 */
import { act, cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

const pressed = vi.fn()

// The action shows its loading state and ends without the write having been accepted: `onSucceeded` is not called.
vi.mock('../../hooks/useHandleActions', async () => {
  const react = await import('react')
  return {
    useHandleAction: () => {
      const [isActionLoading, setLoading] = react.useState(false)
      const handleAction = async () => {
        pressed()
        setLoading(true)
        await new Promise((resolve) => { setTimeout(resolve, 20) })
        setLoading(false)
      }
      return { handleAction, isActionLoading }
    },
  }
})
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', { value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }), writable: true })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
beforeEach(() => {
  localStorage.clear()
  pressed.mockClear()
})
afterEach(() => { cleanup() })

const widgetData = (initialValues: Record<string, unknown>): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', loading: { display: true }, resourceRefId: 'ref', type: 'rest' }] },
  initialValues,
  schema: { properties: { name: { title: 'Name', type: 'string' }, size: { title: 'Size', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
})

const Host = () => {
  const [data, setData] = useState(widgetData({ name: 'first' }))
  return <><Form resourcesRefs={{ items: [] }} uid='u' widgetData={data} /><button onClick={() => { setData(widgetData({ name: 'second', size: 'large' })) }} type='button'>Read again</button></>
}
const input = (id: string) => document.querySelector(`input[id$="__${id}"]`) as HTMLInputElement
const type = (id: string, value: string) => { fireEvent.change(input(id), { target: { value } }) }
const settle = () => act(() => new Promise<void>((resolve) => { setTimeout(resolve, 80) }))
const click = (text: string) => { fireEvent.click([...document.querySelectorAll('button')].find((node) => node.textContent?.trim() === text) as HTMLElement) }
const submit = async () => {
  fireEvent.submit(document.querySelector('form') as HTMLFormElement)
  await waitFor(() => { expect(pressed).toHaveBeenCalledTimes(1) })
  await settle()
}

describe('a submit that was not accepted', () => {
  it('keeps what was typed when the widget is read again', async () => {
    render(<Host />)
    type('name', 'typed')
    await submit()
    click('Read again')
    await settle()
    expect(input('name').value).toBe('typed')
    expect(input('size').value).toBe('')
  })

  it('keeps the fields mounted while the action loads', async () => {
    render(<Host />)
    type('name', 'typed')
    const before = input('name')
    await submit()
    expect(input('name')).toBe(before)
  })

  it('follows the newest answer again once the person has reset the form', async () => {
    render(<Host />)
    type('name', 'typed')
    await submit()
    click('Reset')
    await settle()
    click('Read again')
    await settle()
    expect(input('name').value).toBe('second')
    expect(input('size').value).toBe('large')
  })
})
