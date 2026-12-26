// @vitest-environment jsdom
// The fixtures hold the `${…}` expressions a chart writes.
/* eslint-disable no-template-curly-in-string */
import { cleanup, fireEvent, render, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'
import { missingHidden, withRootHidden } from './rootHidden'

const sent: { action: string; opened: unknown; values: unknown }[] = []
const errors: string[] = []
let draft: Record<string, unknown> | null = null
vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: (action: { id: string }, _refs: unknown, values: unknown, ...rest: unknown[]) => {
    const write = rest.find((each): each is { opened: unknown } => typeof each === 'object' && each !== null && 'opened' in each)
    sent.push({ action: action.id, opened: write?.opened, values })
    return Promise.resolve()
  },
  isActionLoading: false }),
}))
vi.mock('antd/es/app/useApp', async () => {
  const { vi: hoisted } = await import('vitest')
  return { default: () => ({ message: {}, modal: {}, notification: { error: (args: { description: string }) => { errors.push(args.description) }, info: hoisted.fn(), success: hoisted.fn() } }) }
})
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useBlocker: () => ({ state: 'unblocked' }), useLocation: () => ({ pathname: '/', search: '' }), useNavigate: () => vi.fn(), useParams: () => ({}), useSearchParams: () => [new URLSearchParams(), vi.fn()] }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', { value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }), writable: true })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
  window.HTMLElement.prototype.scrollIntoView = noop
})
afterEach(() => {
  cleanup()
  sent.length = 0
  errors.length = 0
  draft = null
})

const schema = {
  properties: { kind: { type: 'string' }, note: { title: 'Note', type: 'string' }, replaces: { type: 'string' }, target: { type: 'string' } },
  type: 'object',
}
const actions = (name: string) => ({
  rest: [
    { id: 'submit', ops: [{ payloadToOverride: [{ name: 'metadata.name', value: name }], resourceRefId: 'r' }], resourceRefId: 'r', type: 'rest' },
    { id: 'other', ops: [{ payloadToOverride: [{ name: 'metadata.name', value: name }], resourceRefId: 'r' }], resourceRefId: 'r', type: 'rest' },
  ],
})
const open = (widgetData: Record<string, unknown>) => {
  const data = { actions: actions('${ .json.target }'), propertiesToHide: ['target', 'kind', 'replaces'], schema, submitActionId: 'submit', ...widgetData } as unknown as FormWidgetData
  const items = [{ allowed: true, id: 'r', path: '/call?resource=things&name=x&namespace=demo', payload: {}, verb: 'PATCH' as const }]
  return render(<Form resourcesRefs={{ items }} uid='u' widgetData={data} />)
}
const submit = () => { fireEvent.submit(document.querySelector('form') as HTMLFormElement) }
const sentOnce = () => waitFor(() => { expect(sent).toHaveLength(1) })

describe('a root field in propertiesToHide goes with the submit', () => {
  it('sends the value the page gave it, and it is not a change of the person’s', async () => {
    open({ initialValues: { note: 'a', target: 'bob' } })
    fireEvent.change(document.querySelector('input') as HTMLInputElement, { target: { value: 'b' } })
    submit()
    await sentOnce()
    expect(sent[0].values).toEqual({ note: 'b', target: 'bob' })
    expect(sent[0].opened).toEqual({ note: 'a', target: 'bob' })
  })

  it('picks the submit action by a hidden field', async () => {
    open({ initialValues: { kind: 'swap', target: 'bob' }, submitActionSelector: { default: 'submit', field: 'kind', map: { swap: 'other' } } })
    submit()
    await sentOnce()
    expect(sent[0].action).toBe('other')
  })

  it('never takes it from an Agentiko draft', async () => {
    draft = { note: 'drafted', target: 'mallory' }
    open({ initialValues: { target: 'bob' } })
    submit()
    await sentOnce()
    expect(sent[0].values).toEqual({ note: 'drafted', target: 'bob' })
  })

  it('sends nothing, and says why, when a write reads a hidden field the page gave no value', async () => {
    draft = { target: 'mallory' }
    open({ initialValues: { note: 'a' } })
    submit()
    await waitFor(() => { expect(errors).toHaveLength(1) })
    expect(errors[0]).toBe('This action needs a value that isn’t here, so nothing was sent.')
    expect(sent).toHaveLength(0)
  })

  it('sends when the write has its own fallback for the absent value', async () => {
    open({ actions: actions('${ (.json.target // "none") }'), initialValues: { note: 'a' } })
    submit()
    await sentOnce()
    expect(sent[0].values).toEqual({ note: 'a' })
  })
})

describe('the other ways out of the same form', () => {
  it('a secondary action gets the hidden field too', async () => {
    const view = open({ initialValues: { note: 'a', target: 'bob' }, secondaryActions: [{ actionId: 'other', label: 'Check' }] })
    fireEvent.click(view.getByRole('button', { name: 'Check' }))
    await sentOnce()
    expect(sent[0]).toMatchObject({ action: 'other', values: { note: 'a', target: 'bob' } })
  })

  it('the Review does not show it, and the confirmed send carries it', async () => {
    const view = open({ initialValues: { note: 'a', target: 'bob-hidden' }, reviewBeforeSubmit: true })
    submit()
    await view.findByRole('button', { name: /^(Create|Save)$/ })
    expect(document.body.textContent).not.toContain('bob-hidden')
    fireEvent.click(view.getByRole('button', { name: /^(Create|Save)$/ }))
    await sentOnce()
    expect(sent[0].values).toEqual({ note: 'a', target: 'bob-hidden' })
  })
})

describe('withRootHidden and missingHidden', () => {
  const hidden = { hide: ['target', 'kind', 'password', 'notInSchema'], schema: { properties: { kind: {}, password: {}, target: {} } }, secretPaths: [['password']], server: { notInSchema: 'x', password: 'p', target: ['a'] } }

  it('drops what something else put under a hidden name, and takes no secret and no unknown field', () => {
    expect(withRootHidden({ kind: 'from-a-saved-draft', note: 'n' }, hidden)).toEqual({ note: 'n', target: ['a'] })
  })

  it('reads an expression’s own fallback as one', () => {
    const action = (value: string) => ({ payloadToOverride: [{ name: 'n', value }] })
    expect(missingHidden(action('${ ((.json.kind // "") | ascii_upcase) }'), {}, hidden)).toEqual([])
    expect(missingHidden(action('${ .json.kindred }'), {}, hidden)).toEqual([])
    expect(missingHidden(action('${ .json.kind + "-x" }'), {}, hidden)).toEqual(['kind'])
  })
})
