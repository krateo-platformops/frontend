// @vitest-environment jsdom
/** `submitCooldown`: the primary button rests after an accepted submit, and for a 429's Retry-After. */
import { act, cleanup, fireEvent, render, renderHook, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ActionFailure } from '../../hooks/actionFailure'

import Form, { type FormWidgetData } from './Form'
import { useSubmitCooldown } from './useSubmitCooldown'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction, isActionLoading: false }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
beforeEach(() => {
  vi.useFakeTimers()
  handleAction.mockClear()
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const tooMany = (retryAfter?: number): ActionFailure => ({ kind: 'http', message: '', reason: 'Too many requests', status: 429, ...(retryAfter ? { retryAfter } : {}) })

describe('useSubmitCooldown', () => {
  it('rests for `seconds` after an accepted write, counting down to free', () => {
    const { result } = renderHook(() => useSubmitCooldown({ seconds: 30 }))
    expect(result.current.remaining).toBe(0)
    act(() => { result.current.wrapSucceeded(() => undefined)() })
    expect(result.current.remaining).toBe(30)
    act(() => { vi.advanceTimersByTime(10_000) })
    expect(result.current.remaining).toBe(20)
    act(() => { vi.advanceTimersByTime(20_000) })
    expect(result.current.remaining).toBe(0)
  })

  it('a 429 with a Retry-After rests for the seconds it asks; one without asks nothing', () => {
    const { result } = renderHook(() => useSubmitCooldown({}))
    act(() => { result.current.wrapFailed(() => true)(tooMany()) })
    expect(result.current.remaining).toBe(0)
    act(() => { result.current.wrapFailed(() => true)(tooMany(45)) })
    expect(result.current.remaining).toBe(45)
  })

  it('a post answer: 2xx rests for `seconds`, 429 for its Retry-After, anything else not at all', () => {
    const { result } = renderHook(() => useSubmitCooldown({ seconds: 10 }))
    act(() => { result.current.onAnswer({ body: undefined, kind: 'answer', status: 500 }) })
    expect(result.current.remaining).toBe(0)
    act(() => { result.current.onAnswer({ body: undefined, kind: 'answer', retryAfter: 60, status: 429 }) })
    expect(result.current.remaining).toBe(60)
  })

  it('CONTROL: without `submitCooldown` nothing ever rests', () => {
    const { result } = renderHook(() => useSubmitCooldown(undefined))
    act(() => {
      result.current.wrapSucceeded(() => undefined)()
      result.current.wrapFailed(() => true)(tooMany(45))
      result.current.onAnswer({ body: undefined, kind: 'answer', retryAfter: 60, status: 429 })
    })
    expect(result.current.remaining).toBe(0)
  })
})

/** A write the server accepted: the Form's `onSucceeded` (the 13th argument of handleAction) is called. */
const accepted = (...args: unknown[]) => {
  (args[12] as () => void)()
  return Promise.resolve()
}

describe('Form submitCooldown', () => {
  const widgetData = (extra: Partial<FormWidgetData> = {}): FormWidgetData => ({
    actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
    schema: { properties: { name: { title: 'Name', type: 'string' } }, type: 'object' },
    submitActionId: 'submit',
    ...extra,
  })

  it('after an accepted write the button is disabled with the reason, and free again after the wait', async () => {
    handleAction.mockImplementationOnce(accepted)
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData({ submitCooldown: { seconds: 5 } })} />)
    const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Submit' })
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    fireEvent.click(button())
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(button().disabled).toBe(true)
    expect(document.querySelector('[data-form-cooldown]')?.textContent).toBe('You can send again in 5 seconds.')
    act(() => { vi.advanceTimersByTime(5000) })
    expect(button().disabled).toBe(false)
    expect(document.querySelector('[data-form-cooldown]')).toBeNull()
  })

  it('CONTROL: without it the button is free after a write', async () => {
    handleAction.mockImplementationOnce(accepted)
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'x' } })
    fireEvent.click(screen.getByRole('button', { name: 'Submit' }))
    await act(async () => { await vi.advanceTimersByTimeAsync(0) })
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Submit' }).disabled).toBe(false)
  })
})
