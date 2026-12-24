// @vitest-environment jsdom
/**
 * Two forms on one page that hold a field of the same name (the Settings access page has a Give-access form and a Share form,
 * both with `subjectName`): each field keeps an id of its own, so a label points at ITS field, clicking it puts the cursor
 * there, and the field has its own accessible name. The field ids carry the form's own prefix.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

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

vi.mock('../../context/ConfigContext', () => ({
  useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://snowplow.test' } } }),
}))
vi.mock('../../utils/getAccessToken', () => ({ getAccessToken: () => 'token-1' }))

const SCHEMA = { properties: { subjectName: { title: 'Name', type: 'string' } }, type: 'object' }
const data = (): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  stringSchema: JSON.stringify(SCHEMA),
  submitActionId: 'submit',
})
const REFS: ResourcesRefs = { items: [{ allowed: true, id: 'ref', path: '/call?resource=roles&name=x&namespace=demo', payload: {}, verb: 'POST' }] }

const renderTwo = () => render(
  <QueryClientProvider client={new QueryClient()}>
    <div data-testid='first'><Form resourcesRefs={REFS} uid='a' widgetData={data()} /></div>
    <div data-testid='second'><Form resourcesRefs={REFS} uid='b' widgetData={data()} /></div>
  </QueryClientProvider>,
)

describe('Form — field ids of two forms on one page', () => {
  it('no two controls share an id', () => {
    renderTwo()
    const ids = [...document.querySelectorAll('input[id]')].map((input) => input.id)
    expect(ids).toHaveLength(2)
    expect(new Set(ids).size).toBe(2)
  })

  it('each label points at the field of its own form', () => {
    renderTwo()
    for (const area of ['first', 'second']) {
      const root = screen.getByTestId(area)
      const label = root.querySelector('label[for]') as HTMLLabelElement
      expect(root.contains(document.getElementById(label.htmlFor))).toBe(true)
    }
  })

  it('clicking the second form\'s label focuses the second form\'s field, and the field is named by it', () => {
    renderTwo()
    const second = screen.getByTestId('second')
    const label = second.querySelector('label[for]') as HTMLLabelElement
    const field = second.querySelector('input') as HTMLInputElement
    const clicked = vi.fn()
    field.addEventListener('click', clicked)
    // The label's control is the field of its own form (a browser moves focus there; jsdom does not, so the target and the click it forwards are checked).
    expect(label.control).toBe(field)
    fireEvent.click(label)
    expect(clicked).toHaveBeenCalledTimes(1)
    expect(screen.getAllByRole('textbox', { name: /^Name/ })).toHaveLength(2)
  })

  it('getByLabel finds each form\'s own field, and both text boxes have a name', () => {
    renderTwo()
    const first = within(screen.getByTestId('first')).getByLabelText(/^Name/)
    const second = within(screen.getByTestId('second')).getByLabelText(/^Name/)
    expect(first).not.toBe(second)
    expect(screen.getByTestId('first').contains(first)).toBe(true)
    expect(screen.getByTestId('second').contains(second)).toBe(true)
    for (const box of screen.getAllByRole('textbox')) { expect(box.getAttribute('id')).toBeTruthy() }
    expect(screen.getAllByRole('textbox', { name: /^Name/ })).toHaveLength(2)
  })
})
