// @vitest-environment jsdom
/**
 * `secondaryActions`: buttons beside the submit that run an action with the form's CURRENT values, after the form's own validation,
 * and leave the form open (a "Test connection" before Save). `clearExtrasOnEdit`: page extras dropped when a value is edited.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { PageActionExtrasProvider, usePageActionExtras, usePageActionExtrasWriter } from '../../context/PageActionExtrasContext'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn(() => Promise.resolve())
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction, isActionLoading: false }) }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: () => undefined, success: () => undefined } }) }))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: () => undefined }) }))
vi.mock('react-router', () => ({ useNavigate: () => () => undefined }))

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
afterEach(() => {
  cleanup()
  handleAction.mockClear()
})

const probe = { id: 'probe', resourceRefId: 'probe', type: 'rest' as const }
const save = { id: 'save', resourceRefId: 'save', type: 'rest' as const }
const base = {
  actions: { rest: [probe, save] },
  schema: { properties: { url: { title: 'Registry URL', type: 'string' } }, required: ['url'], type: 'object' },
  secondaryActions: [{ actionId: 'probe', label: 'Test fetch' }, { actionId: 'ghost', label: 'Ghost' }],
  submitActionId: 'save',
} as unknown as FormWidgetData

const state: { extras: Record<string, string>; writer?: ReturnType<typeof usePageActionExtrasWriter> } = { extras: {} }
const Watch = () => {
  state.extras = usePageActionExtras()
  state.writer = usePageActionExtrasWriter()
  return null
}
const renderForm = (extra: Partial<FormWidgetData> = {}) => render(
  <PageActionExtrasProvider>
    <Watch />
    <Form resourcesRefs={{ items: [{ allowed: true, id: 'probe', path: '/call/probe', verb: 'POST' }, { allowed: true, id: 'save', path: '/call/save', verb: 'POST' }] } as never} uid='u' widgetData={{ ...base, ...extra }} />
  </PageActionExtrasProvider>,
)
const type = (value: string) => { fireEvent.change(screen.getByRole('textbox'), { target: { value } }) }

describe('secondaryActions', () => {
  it('draws a button for each action that exists, and leaves out one that does not', () => {
    renderForm()
    expect(screen.getByRole('button', { name: 'Test fetch' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Ghost' })).toBeNull()
  })

  it('runs its action with the values typed, and the form stays open with them', async () => {
    renderForm()
    type('https://registry.example/charts')
    fireEvent.click(screen.getByRole('button', { name: 'Test fetch' }))
    await waitFor(() => { expect(handleAction).toHaveBeenCalledTimes(1) })
    const [picked, , values] = handleAction.mock.calls[0] as unknown as [{ id: string }, unknown, Record<string, unknown>]
    expect(picked.id).toBe('probe')
    expect(values).toEqual({ url: 'https://registry.example/charts' })
    expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('https://registry.example/charts')
  })

  it('an invalid form sends nothing: the form shows its own error', async () => {
    renderForm()
    fireEvent.click(screen.getByRole('button', { name: 'Test fetch' }))
    expect(await screen.findByText(/required/i)).toBeTruthy()
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('without any, the bar has no extra button', () => {
    renderForm({ secondaryActions: undefined })
    expect(screen.queryByRole('button', { name: 'Test fetch' })).toBeNull()
  })
})

describe('clearExtrasOnEdit', () => {
  it('drops the listed extras when a value is edited, and keeps the rest', async () => {
    renderForm({ clearExtrasOnEdit: ['probeOk'] })
    act(() => { state.writer?.set({ other: 'kept', probeOk: true }) })
    expect(state.extras).toEqual({ other: 'kept', probeOk: 'true' })
    type('https://registry.example/other')
    await waitFor(() => { expect(state.extras).toEqual({ other: 'kept' }) })
  })

  it('left unset, an edit leaves them as they were', async () => {
    renderForm()
    act(() => { state.writer?.set({ probeOk: true }) })
    type('https://registry.example/other')
    await waitFor(() => { expect(screen.getByRole<HTMLInputElement>('textbox').value).toBe('https://registry.example/other') })
    expect(state.extras).toEqual({ probeOk: 'true' })
  })
})
