// @vitest-environment jsdom
/**
 * A form that creates and stays open starts again once its write was accepted: the next write carries what the person enters
 * next, not what was sent before. A refused or half-written set keeps the entries; a form that edits an object keeps its values.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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

const input = (container: HTMLElement, id: string) => container.querySelector(`input[id$="__${id}"]`) as HTMLInputElement
const type = (container: HTMLElement, id: string, value: string) => { fireEvent.change(input(container, id), { target: { value } }) }

type Verb = 'DELETE' | 'GET' | 'PATCH' | 'POST' | 'PUT'
type Ref = { allowed: boolean; id: string; path: string; payload: object; verb: Verb }
const refs = (verb: Verb, second?: Verb): { items: Ref[] } => ({ items: [{ allowed: true, id: 'ref', path: '/call', payload: {}, verb }, ...(second ? [{ allowed: true, id: 'ref2', path: '/call', payload: {}, verb: second }] : [])] })
const data = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { pick: '', who: 'ada' },
  schema: { properties: { pick: { title: 'Pick', type: 'string' }, who: { title: 'Who', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
  ...extra,
})
const form = (verb: Verb = 'POST', extra: Partial<FormWidgetData> = {}, second?: Verb) => <MemoryRouter><Form resourcesRefs={refs(verb, second)} uid='u' widgetData={data(extra)} /></MemoryRouter>
const mount = (verb: Verb = 'POST', extra: Partial<FormWidgetData> = {}, second?: Verb) => render(form(verb, extra, second))
const setOf = (): Partial<FormWidgetData> => ({ actions: { rest: [{ headers: [], id: 'submit', ops: [{ resourceRefId: 'ref' }, { resourceRefId: 'ref2' }], type: 'rest' }] } as never })
const submit = async (container: HTMLElement, accepted: boolean) => {
  handleAction.mockImplementationOnce(accepted ? acceptWrite : () => Promise.resolve())
  const before = handleAction.mock.calls.length
  fireEvent.submit(container.querySelector('form') as HTMLFormElement)
  await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(before + 1) })
  return handleAction.mock.calls[before]?.[2]
}

describe('a form that creates starts again once its write was accepted', () => {
  it('carries the next entries only, not the ones already sent', async () => {
    const { container } = mount()
    type(container, 'who', 'gina')
    type(container, 'pick', 'A')
    expect(await submit(container, true)).toEqual({ pick: 'A', who: 'gina' })
    await waitFor(() => { expect(input(container, 'pick').value).toBe('') })
    expect(input(container, 'who').value).toBe('ada')
    type(container, 'who', 'hugo')
    type(container, 'pick', 'B')
    expect(await submit(container, true)).toEqual({ pick: 'B', who: 'hugo' })
  })

  it('sends the same entries again at the first click', async () => {
    const { container } = mount()
    type(container, 'pick', 'A')
    await submit(container, true)
    await waitFor(() => { expect(input(container, 'pick').value).toBe('') })
    type(container, 'pick', 'A')
    expect(await submit(container, true)).toEqual({ pick: 'A', who: 'ada' })
  })

  it('a live refresh arriving in between changes nothing the person enters next', async () => {
    const { container, rerender } = mount()
    type(container, 'pick', 'A')
    await submit(container, true)
    rerender(form())
    await waitFor(() => { expect(input(container, 'pick').value).toBe('') })
    type(container, 'pick', 'B')
    rerender(form())
    expect(input(container, 'pick').value).toBe('B')
    expect(await submit(container, true)).toEqual({ pick: 'B', who: 'ada' })
  })

  it('CONTROL: a write that was not accepted (refused, or half written) keeps the entries', async () => {
    const { container } = mount()
    type(container, 'who', 'gina')
    type(container, 'pick', 'A')
    await submit(container, false)
    expect(input(container, 'pick').value).toBe('A')
    expect(input(container, 'who').value).toBe('gina')
  })

  it.each<Verb>(['PATCH', 'PUT'])('CONTROL: a form that edits an object (%s) keeps its values', async (verb) => {
    const { container } = mount(verb)
    type(container, 'pick', 'A')
    await submit(container, true)
    expect(input(container, 'pick').value).toBe('A')
  })

  it('a set of writes that all create starts again', async () => {
    const { container } = mount('POST', setOf(), 'POST')
    type(container, 'pick', 'A')
    await submit(container, true)
    await waitFor(() => { expect(input(container, 'pick').value).toBe('') })
  })

  it('CONTROL: a set that holds a write which saves a setting keeps its values (the saved value is shown)', async () => {
    const { container } = mount('POST', setOf(), 'PATCH')
    type(container, 'pick', 'A')
    await submit(container, true)
    expect(input(container, 'pick').value).toBe('A')
  })

  it('CONTROL: a write whose reference is not known keeps its values', async () => {
    const { container } = mount('GET')
    type(container, 'pick', 'A')
    await submit(container, true)
    expect(input(container, 'pick').value).toBe('A')
  })

  it('a prefilled value is there again, as on a fresh load', async () => {
    const { container } = mount('POST', { initialValues: { pick: 'prefilled', who: 'ada' } })
    type(container, 'pick', 'other')
    type(container, 'who', 'gina')
    await submit(container, true)
    await waitFor(() => { expect(input(container, 'pick').value).toBe('prefilled') })
    expect(input(container, 'who').value).toBe('ada')
  })

  it('what the write created is shown from the next answer', async () => {
    const { container, rerender } = mount()
    type(container, 'who', 'gina')
    await submit(container, true)
    rerender(<MemoryRouter><Form resourcesRefs={refs('POST')} uid='u' widgetData={data({ initialValues: { pick: '', who: 'saved' } })} /></MemoryRouter>)
    await waitFor(() => { expect(input(container, 'who').value).toBe('saved') })
  })

  it('a live refresh between the send and the answer brings nothing back', async () => {
    const { container, rerender } = mount()
    type(container, 'pick', 'A')
    handleAction.mockImplementationOnce(async (...args: unknown[]) => {
      rerender(form())
      await acceptWrite(...args)
    })
    fireEvent.submit(container.querySelector('form') as HTMLFormElement)
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    await waitFor(() => { expect(input(container, 'pick').value).toBe('') })
    rerender(form())
    expect(input(container, 'pick').value).toBe('')
  })

  it('a draft resumed from an earlier visit does not come back', async () => {
    localStorage.setItem('K_draft__me__ns__orders', JSON.stringify({ pick: 'fromdraft' }))
    localStorage.setItem('K_draft_at__me__ns__orders', String(Date.now()))
    const { container } = mount('POST', { draftActionId: 'draft', initialValues: { __owner: 'me__ns__orders', pick: '', who: 'ada' } })
    await waitFor(() => { expect(input(container, 'pick').value).toBe('fromdraft') })
    await submit(container, true)
    await waitFor(() => { expect(input(container, 'pick').value).toBe('') })
    expect(localStorage.getItem('K_draft__me__ns__orders')).toBeNull()
  })
})
