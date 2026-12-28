// @vitest-environment jsdom
/* eslint-disable no-template-curly-in-string -- the ${…} jq-override DSL is the subject under test */
/**
 * The edit form of a composition writes `spec: ${ .json }`. With a secret field in the schema (a blueprint's password, or, for a person who
 * only holds a share, every free text: the cluster's copy of the schema names no secret) that whole-form override was refused, so nothing was
 * ever sent. This drives the REAL Form and hands what it submits (values, secret paths) to the REAL body builder, as the dispatcher does:
 * the body is the whole spec, nothing goes to /jq, a secret that was not typed is not in it, a typed one is.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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
let refuseNext = false
const handleAction = vi.fn(async (...args: unknown[]) => {
  if (refuseNext) {
    // What the dispatcher does for a write it refused before sending: hand the Form an 'unsent' failure.
    const onFailed = args[10] as ((failure: unknown) => boolean) | undefined
    onFailed?.({ kind: 'unsent', message: 'The action value "spec" reads the whole form.', reason: 'SecretExpressionError' })
    return
  }
  const [action, , values, , , , secretPaths] = args as [RestAction, unknown, Record<string, unknown>, unknown, unknown, unknown, Array<readonly string[]>]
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
  refuseNext = false
  localStorage.clear()
})
afterEach(() => { cleanup() })

// The cluster's copy of a blueprint's schema, as the share-only route builds it: every free text write-only, numbers and enums as they are.
const SCHEMA = {
  properties: {
    message: { title: 'Message', type: 'string', writeOnly: true },
    pullPolicy: { enum: ['Always', 'IfNotPresent'], title: 'Pull policy', type: 'string' },
    replicas: { default: 1, minimum: 1, title: 'Replicas', type: 'integer' },
    title: { title: 'Title', type: 'string', writeOnly: true },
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
const data = (): FormWidgetData => ({
  actions: { rest: [EDIT_ACTION] },
  initialValues: { pullPolicy: 'IfNotPresent', replicas: 1 },
  stringSchema: JSON.stringify(SCHEMA),
  submitActionId: 'submit',
})
const input = (container: HTMLElement, id: string) => container.querySelector<HTMLInputElement>(`input[id="${id}"], input[id$="_${id}"]`) as HTMLInputElement
const WAIT = { timeout: 30_000 }
const save = async () => {
  fireEvent.click(screen.getByText('Submit'))
  await vi.waitFor(() => { expect(bodies).toHaveLength(1) }, WAIT)
}

describe('the edit form with write-only fields saves the whole spec', { timeout: 60_000 }, () => {
  it('changes one number: the body is the whole spec with that number, the hidden texts are not in it, nothing goes to /jq', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data()} />)
    fireEvent.change(input(container, 'replicas'), { target: { value: '2' } })
    await save()
    expect(bodies[0]).toEqual({ spec: { pullPolicy: 'IfNotPresent', replicas: 2 } })
    expect(jqRequests).toHaveLength(0)
  })

  it('a hidden text that was typed is in the body, the other is not', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data()} />)
    fireEvent.change(input(container, 'title'), { target: { value: 'New title' } })
    await save()
    expect(bodies[0]).toEqual({ spec: { pullPolicy: 'IfNotPresent', replicas: 1, title: 'New title' } })
    expect(jqRequests).toHaveLength(0)
  })

  it('a hidden text typed into and cleared again is not in the body', async () => {
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data()} />)
    fireEvent.change(input(container, 'message'), { target: { value: 'typed' } })
    fireEvent.change(input(container, 'message'), { target: { value: '' } })
    await save()
    expect(bodies[0]).toEqual({ spec: { pullPolicy: 'IfNotPresent', replicas: 1 } })
  })

  it('a write refused before it was sent is told inside the form, and what was typed is still in the fields', async () => {
    refuseNext = true
    const { container } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data()} />)
    fireEvent.change(input(container, 'replicas'), { target: { value: '7' } })
    fireEvent.change(input(container, 'title'), { target: { value: 'Typed title' } })
    fireEvent.click(screen.getByText('Submit'))
    await vi.waitFor(() => { expect(screen.getByRole('alert')).toBeTruthy() }, WAIT)
    expect(input(container, 'replicas').value).toBe('7')
    expect(input(container, 'title').value).toBe('Typed title')
    expect(bodies).toHaveLength(0)
    expect(jqRequests).toHaveLength(0)
  })
})
