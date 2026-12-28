// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- the ${…} jq-override DSL is the subject under test */
/**
 * A `writeOnly` BLOCK through the REAL Form: typed into while its switch is on, and left alone on an object that already has one. Nothing
 * of it is shown, and a save that does not touch it neither empties nor overwrites it.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

import { planChangedWrite, type ChangedRuntime } from '../../hooks/actionChangedWrite'
import { buildPayload } from '../../hooks/buildPayload'
import type { WidgetAction } from '../../types/Widget'
import { resolveJqExpression } from '../../utils/jq-expression'

import Form, { type FormWidgetData } from './Form'

type RestAction = WidgetAction & { type: 'rest' }

const jqRequests: string[] = []
vi.stubGlobal('fetch', vi.fn((url: string) => {
  jqRequests.push(url)
  return Promise.resolve({ json: () => Promise.resolve('jq-result'), ok: true, text: () => Promise.resolve('"jq-result"') } as unknown as Response)
}))

const bodies: unknown[] = []
const submitted: { changed?: ChangedRuntime; secretPaths: Array<readonly string[]>; values: Record<string, unknown> }[] = []
let refuseNext = false
const handleAction = vi.fn(async (...args: unknown[]) => {
  if (refuseNext) {
    // What the dispatcher does for a write it refused before sending: hand the Form an 'unsent' failure.
    const onFailed = args[10] as ((failure: unknown) => boolean) | undefined
    onFailed?.({ kind: 'unsent', message: 'The action value "spec" reads the whole form.', reason: 'SecretExpressionError' })
    return
  }
  const [action, , values, , , , secretPaths] = args as [RestAction, unknown, Record<string, unknown>, unknown, unknown, unknown, Array<readonly string[]>]
  submitted.push({ changed: args[13] as ChangedRuntime | undefined, secretPaths, values })
  bodies.push(await buildPayload(action, {}, values, (expression, data) => resolveJqExpression('http://sp/jq', expression, data), secretPaths))
})

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction, isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
})
beforeEach(() => {
  handleAction.mockClear()
  jqRequests.length = 0
  bodies.length = 0
  submitted.length = 0
  refuseNext = false
  localStorage.clear()
})
afterEach(() => { cleanup() })

const SCHEMA = {
  properties: {
    auth: { properties: { token: { title: 'Token', type: 'string' }, user: { title: 'User', type: 'string' } }, title: 'Auth', type: 'object', writeOnly: true },
    replicas: { title: 'Replicas', type: 'integer' },
    useAuth: { title: 'Use auth', type: 'boolean' },
  },
  type: 'object',
}
const EDIT_ACTION: RestAction = {
  headers: [{ name: 'Content-Type', value: 'application/merge-patch+json' }] as unknown as RestAction['headers'],
  id: 'submit',
  payloadToOverride: [{ name: 'spec', value: '${ .json }' }],
  resourceRefId: 'edit-composition',
  type: 'rest',
}
const data = (initialValues: Record<string, unknown>): FormWidgetData => ({
  actions: { rest: [EDIT_ACTION] },
  displayingDependencies: [{ dependsOn: { conditionType: 'value', name: 'useAuth', value: { booleanValue: true, type: 'boolean' } }, name: 'auth' }],
  initialValues,
  stringSchema: JSON.stringify(SCHEMA),
  submitActionId: 'submit',
} as unknown as FormWidgetData)
const input = (container: HTMLElement, id: string) => container.querySelector<HTMLInputElement>(`input[id$="_${id}"]`)
const save = async () => {
  fireEvent.click(screen.getByText('Submit'))
  await vi.waitFor(() => { expect(bodies).toHaveLength(1) }, { timeout: 30_000 })
}
const mount = (initialValues: Record<string, unknown>) => render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(initialValues)} />)

describe('an optional write-only block switched on and off', { timeout: 60_000 }, () => {
  it('on: its fields are password fields, and what was typed is sent', async () => {
    const { container } = mount({ replicas: 1 })
    expect(input(container, 'auth_token')).toBeNull()
    fireEvent.click(screen.getByRole('switch'))
    expect(input(container, 'auth_token')?.type).toBe('password')
    expect(input(container, 'auth_user')?.type).toBe('password')
    fireEvent.change(input(container, 'auth_token')!, { target: { value: 'T0KEN-typed' } })
    await save()
    expect(bodies[0]).toMatchObject({ spec: { auth: { token: 'T0KEN-typed' }, useAuth: true } })
    expect(jqRequests).toHaveLength(0)
  })

  it('switched off again: nothing of it is sent', async () => {
    const { container } = mount({ replicas: 1 })
    fireEvent.click(screen.getByRole('switch'))
    fireEvent.change(input(container, 'auth_token')!, { target: { value: 'T0KEN-typed' } })
    fireEvent.click(screen.getByRole('switch'))
    await save()
    expect(JSON.stringify(bodies[0])).not.toContain('T0KEN-typed')
  })
})

describe('editing an object that has the block', { timeout: 60_000 }, () => {
  const SAVED = { auth: { token: 'T0KEN-saved', user: 'saved-user' }, replicas: 1, useAuth: true }

  it('shows nothing of it', () => {
    const { container } = mount(SAVED)
    expect(input(container, 'auth_token')?.value).toBe('')
    expect(input(container, 'auth_user')?.value).toBe('')
    expect(container.innerHTML).not.toMatch(/T0KEN-saved|saved-user/)
  })

  it('a save that does not touch it neither empties nor overwrites it: the merge patch has no auth', async () => {
    const { container } = mount(SAVED)
    fireEvent.change(input(container, 'replicas')!, { target: { value: '2' } })
    await save()
    expect(bodies[0]).toEqual({ spec: { replicas: 2, useAuth: true } })
  })

  it('a changed-fields save touches nothing under it either', async () => {
    const { container } = mount(SAVED)
    fireEvent.change(input(container, 'replicas')!, { target: { value: '2' } })
    await save()
    const [{ changed, secretPaths, values }] = submitted
    const plan = planChangedWrite(EDIT_ACTION, 'PATCH', changed, values, secretPaths)
    expect(plan?.kind).toBe('send')
    expect(JSON.stringify(plan?.kind === 'send' ? plan.ops : [])).not.toContain('auth')
  })
})
