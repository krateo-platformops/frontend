// @vitest-environment jsdom
/**
 * A `type: number` field (core-provider will emit CRD schemas with `type: number`, a `default` and a
 * `format` such as `double` where it emitted `type: string`) in the real Form: it shows its default,
 * keeps a typed decimal as typed, and submits it as a JSON NUMBER; an `integer` sibling behaves as it
 * always did.
 */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())
let agentDraft: Record<string, unknown> | null = null

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: agentDraft, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }),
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
  agentDraft = null
  localStorage.clear()
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix */
const SCHEMA = {
  type: 'object',
  properties: {
    ratio: { title: 'Ratio', type: 'number', default: 2.5, format: 'double' },
    replicas: { title: 'Replicas', type: 'integer', default: 3 },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const widgetData = (): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  stringSchema: JSON.stringify(SCHEMA),
  submitActionId: 'submit',
})

const input = (id: string) => document.querySelector<HTMLInputElement>(`input[id$="__${id}"]`) as HTMLInputElement
const submit = () => { fireEvent.submit(document.querySelector('form') as HTMLFormElement) }
const submitted = async (): Promise<Record<string, unknown>> => {
  submit()
  await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
  return handleAction.mock.calls[0][2] as Record<string, unknown>
}

describe('Form: number and integer fields', () => {
  it('shows the number default, 2.5, and the integer default', () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    expect(input('ratio').value).toBe('2.5')
    expect(input('replicas').value).toBe('3')
  })

  it('submits the untouched defaults as numbers', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    expect(await submitted()).toEqual({ ratio: 2.5, replicas: 3 })
  })

  it('keeps a typed 7.5 as 7.5 and submits it as a JSON number, not "7.5"', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    fireEvent.change(input('ratio'), { target: { value: '7.5' } })
    expect(input('ratio').value).toBe('7.5')
    const values = await submitted()
    expect(values.ratio).toBe(7.5)
    expect(typeof values.ratio).toBe('number')
    expect(JSON.stringify(values)).toContain('"ratio":7.5')
  })

  it('keeps more decimals than a rounding would, and a small one', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    fireEvent.change(input('ratio'), { target: { value: '0.125' } })
    expect(input('ratio').value).toBe('0.125')
    expect((await submitted()).ratio).toBe(0.125)
  })

  it('the integer field submits a typed whole number as a number', async () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={widgetData()} />)
    fireEvent.change(input('replicas'), { target: { value: '5' } })
    const values = await submitted()
    expect(values.replicas).toBe(5)
    expect(typeof values.replicas).toBe('number')
  })
})
