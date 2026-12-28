// @vitest-environment jsdom
/**
 * A chosen value that its list no longer offers is never shown as raw text: the label last shown stays, marked as no longer
 * available, or a neutral sentence stands for it. It can be removed, it is not emptied or replaced by itself, and the
 * check that refuses it on submit stays.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

import Form, { type FormWidgetData } from './Form'

const handleAction = vi.fn((..._args: unknown[]) => Promise.resolve())

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: null, nonce: 0 }),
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
  localStorage.clear()
})
afterEach(() => { cleanup() })

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } } }),
}))
vi.mock('../../utils/getAccessToken', () => ({ getAccessToken: () => 'token-1' }))

const RAW = 'composition.krateo.io/v1-2-0|Thing|things|team|orders|0f3a'
let listed: Array<{ label: string; value: string }> = []
let answer: Promise<Response> | null = null
beforeEach(() => {
  handleAction.mockClear()
  listed = [{ label: 'Orders service', value: RAW }, { label: 'Billing', value: 'billing|1' }]
  answer = null
  vi.stubGlobal('fetch', vi.fn<typeof fetch>(() => answer ?? Promise.resolve(new Response(JSON.stringify({ status: listed }), { status: 200 }))))
})
afterEach(() => { cleanup() })

const REFS: ResourcesRefs = { items: [{ allowed: true, id: 'things', path: '/call?resource=restactions&name=things&namespace=demo', payload: {}, verb: 'GET' }] }

const mount = (properties: Record<string, unknown>, extra: Partial<FormWidgetData> = {}) => {
  const client = new QueryClient()
  const data: FormWidgetData = {
    actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
    stringSchema: JSON.stringify({ properties, type: 'object' }),
    submitActionId: 'submit',
    ...extra,
  }
  const view = render(<QueryClientProvider client={client}><Form resourcesRefs={REFS} uid='u' widgetData={data} /></QueryClientProvider>)
  return { client, view }
}
const REMOTE = { target: { title: 'Compositions', type: 'string' } }
const CLOSED: Partial<FormWidgetData> = { autocomplete: [{ closed: true, name: 'target', resourceRefId: 'things' }] }

const item = (label: string) => screen.getByText(label, { selector: '[class*="fieldName"]' }).closest('.ant-form-item') as HTMLElement
const shown = (label: string) => item(label).textContent ?? ''
const submit = () => { fireEvent.click(screen.getByRole('button', { name: /submit|create/i })) }
const GONE = 'A choice that is no longer available'

describe('a chosen value the list no longer offers', () => {
  it('keeps the label last shown, marked, and is refused on submit without its raw text', async () => {
    const { client } = mount(REMOTE, { ...CLOSED, initialValues: { target: RAW } })
    await waitFor(() => { expect(shown('Compositions')).toContain('Orders service') })
    listed = [{ label: 'Billing', value: 'billing|1' }]
    await act(() => client.invalidateQueries())
    await waitFor(() => { expect(shown('Compositions')).toContain('Orders service (no longer available)') })
    submit()
    await screen.findByText(/Compositions: no longer available \(Orders service\)/)
    expect(document.body.textContent).not.toContain(RAW)
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('says it in a neutral sentence when no label is known, and can be removed', async () => {
    listed = [{ label: 'Billing', value: 'billing|1' }]
    mount(REMOTE, { ...CLOSED, initialValues: { target: RAW } })
    await waitFor(() => { expect(shown('Compositions')).toContain(GONE) })
    expect(document.body.textContent).not.toContain(RAW)
    fireEvent.click(item('Compositions').querySelector('.ant-select-clear') as HTMLElement)
    await waitFor(() => { expect(shown('Compositions')).not.toContain(GONE) })
  })

  it('shows no raw text while the list is still loading', () => {
    answer = new Promise<Response>(() => undefined)
    mount(REMOTE, { ...CLOSED, initialValues: { target: RAW } })
    expect(shown('Compositions')).toContain('Loading…')
    expect(document.body.textContent).not.toContain(RAW)
  })

  it('marks the one chip of several', async () => {
    listed = [{ label: 'Billing', value: 'billing|1' }]
    mount({ target: { items: { type: 'string' }, title: 'Compositions', type: 'array' } }, { ...CLOSED, initialValues: { target: ['billing|1', RAW] } })
    await waitFor(() => { expect(shown('Compositions')).toContain(GONE) })
    expect(shown('Compositions')).toContain('Billing')
    expect(shown('Compositions')).not.toContain(RAW)
    expect(item('Compositions').querySelectorAll('.ant-select-selection-item-remove')).toHaveLength(2)
  })

  it.each([
    ['a long enum', { enum: ['a', 'b', 'c', 'd', 'e'], type: 'string' }, 'gone-value'],
    ['labelled options', { oneOf: ['a', 'b', 'c', 'd', 'e'].map((each) => ({ const: each, title: each.toUpperCase() })), type: 'string' }, 'gone-value'],
    ['a multiple enum', { items: { enum: ['a', 'b'], type: 'string' }, type: 'array' }, ['gone-value']],
    ['segments', { enum: ['a', 'b'], type: 'string' }, 'gone-value'],
    ['cards', { oneOf: ['a', 'b'].map((each) => ({ const: each, description: 'What it does', title: each.toUpperCase() })), type: 'string' }, 'gone-value'],
    ['an only choice', { oneOf: [{ const: 'a', title: 'A' }], type: 'string' }, 'gone-value'],
  ])('%s: a neutral sentence, not the raw value, and not replaced by itself', async (_name, node, held) => {
    mount({ target: { ...node, title: 'Size' } }, { initialValues: { target: held } })
    await waitFor(() => { expect(shown('Size')).toContain(GONE) })
    expect(document.body.textContent).not.toContain('gone-value')
  })

  it('in a plain list the value is the name: it stays, marked', async () => {
    listed = [{ label: 'team-a', value: 'team-a' }]
    const { client } = mount(REMOTE, { ...CLOSED, initialValues: { target: 'team-a' } })
    await waitFor(() => { expect(shown('Compositions')).toContain('team-a') })
    listed = [{ label: 'team-c', value: 'team-c' }]
    await act(() => client.invalidateQueries())
    await waitFor(() => { expect(shown('Compositions')).toContain('team-a (no longer available)') })
  })

  it('says it could not check, not that the choice is gone, when the list cannot be read', async () => {
    answer = Promise.resolve(new Response('{}', { status: 500 }))
    mount(REMOTE, { ...CLOSED, initialValues: { target: RAW } })
    await waitFor(() => { expect(shown('Compositions')).toContain('Couldn’t check this choice') })
    expect(document.body.textContent).not.toContain(RAW)
    expect(document.body.textContent).not.toContain('no longer available')
  })

  it('names a choice it could not check in the confirmation, never its value and never nothing', async () => {
    answer = Promise.resolve(new Response('{}', { status: 500 }))
    const actions: FormWidgetData['actions'] = { rest: [{ confirmation: { fields: [{ field: 'target', param: 'who' }], message: 'Share it?', okLabel: 'Share', title: 'Share it?' }, headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] }
    mount(REMOTE, { ...CLOSED, actions, initialValues: { target: RAW } })
    await waitFor(() => { expect(shown('Compositions')).toContain('Couldn’t check this choice') })
    submit()
    await waitFor(() => { expect(handleAction).toHaveBeenCalled() })
    const sentWith = handleAction.mock.calls[0][0] as { confirmation: { messageParams?: Record<string, string> } }
    expect(sentWith.confirmation.messageParams).toEqual({ who: 'Couldn’t check this choice' })
  })

  it('gives an empty field its only choice, as before', async () => {
    mount({ target: { oneOf: [{ const: 'a', title: 'A' }], title: 'Size', type: 'string' } })
    await waitFor(() => { expect(shown('Size')).toContain('A') })
    expect(shown('Size')).not.toContain('no longer')
  })

  const SEARCHED: Partial<FormWidgetData> = { autocomplete: [{ closed: true, extra: { key: 'q' }, minChars: 2, name: 'target', resourceRefId: 'things' }] }

  it('a searched list keeps the label of the chosen value when a search does not answer it', async () => {
    const { view } = mount(REMOTE, SEARCHED)
    const field = () => view.container.querySelector('input[role="combobox"]') as HTMLInputElement
    fireEvent.mouseDown(item('Compositions').querySelector('.ant-select') as HTMLElement)
    fireEvent.change(field(), { target: { value: 'or' } })
    fireEvent.click(await screen.findByText('Orders service', { selector: '.ant-select-item-option-content *, .ant-select-item-option-content' }))
    listed = [{ label: 'Billing', value: 'billing|1' }]
    fireEvent.mouseDown(item('Compositions').querySelector('.ant-select') as HTMLElement)
    fireEvent.change(field(), { target: { value: 'bil' } })
    await screen.findByText('Billing', { selector: '.ant-select-item-option-content *, .ant-select-item-option-content' })
    expect(shown('Compositions')).toContain('Orders service')
    expect(shown('Compositions')).not.toContain('no longer available')
  })

  it('a value from outside in a list not searched yet is said to be unchecked, not gone', () => {
    mount(REMOTE, { ...SEARCHED, initialValues: { target: RAW } })
    expect(shown('Compositions')).toContain('Couldn’t check this choice')
    expect(document.body.textContent).not.toContain(RAW)
  })

  it('names every value that is gone, in the plural', async () => {
    listed = [{ label: 'Billing', value: 'billing|1' }]
    mount({ target: { items: { type: 'string' }, title: 'Compositions', type: 'array' } }, { ...CLOSED, initialValues: { target: [RAW, 'other|2'] } })
    await waitFor(() => { expect(shown('Compositions')).toContain(GONE) })
    submit()
    await screen.findByText(/Compositions: the chosen value is no longer available/)
    expect(document.body.textContent).not.toContain('other|2')
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('can be removed from segments', async () => {
    mount({ target: { enum: ['a', 'b'], title: 'Size', type: 'string' } }, { initialValues: { target: 'gone-value' } })
    await waitFor(() => { expect(shown('Size')).toContain(GONE) })
    fireEvent.click(screen.getByRole('button', { name: /clear|remove/i }))
    await waitFor(() => { expect(shown('Size')).not.toContain(GONE) })
  })
})
