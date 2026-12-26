// @vitest-environment jsdom
/**
 * The schema's defaults under the values a form is given (seedValues.ts): on a CREATE an object the initial values carry keeps the
 * schema's other defaults inside it; on an EDIT the resource's object stands as it is, so the save writes nothing the resource never had.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: () => Promise.resolve(), isActionLoading: false }),
}))
vi.mock('antd/es/app/useApp', async () => {
  const { vi: hoistedVi } = await import('vitest')
  return { default: () => ({ message: {}, modal: {}, notification: { error: hoistedVi.fn(), info: hoistedVi.fn(), success: hoistedVi.fn() } }) }
})
vi.mock('../../components/Agentiko/agentDraft', () => ({ useAgentDraft: () => ({ draft: null, nonce: 1 }) }))
vi.mock('../Drawer/DrawerContext', () => ({ useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }) }))
vi.mock('../../components/WidgetRenderer', () => ({ default: () => null }))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn() }))

beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
  globalThis.ResizeObserver = class { disconnect = noop; observe = noop; unobserve = noop }
  window.HTMLElement.prototype.scrollIntoView = noop
})
afterEach(() => { cleanup() })

/* eslint-disable sort-keys/sort-keys-fix -- the property order is the field order */
const SCHEMA = {
  type: 'object',
  properties: {
    storage: {
      type: 'object',
      title: 'Storage',
      properties: {
        size: { type: 'string', title: 'Size', default: '10Gi' },
        class: { type: 'string', title: 'Class', default: 'fast' },
      },
    },
  },
}
/* eslint-enable sort-keys/sort-keys-fix */

const widgetData = (initialValues: Record<string, unknown>): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues,
  schema: SCHEMA,
  submitActionId: 'submit',
})
const show = (verb: 'PATCH' | 'POST', initialValues: Record<string, unknown>) => render(<Form resourcesRefs={{ items: [{ allowed: true, id: 'ref', path: '/x', payload: {}, verb }] }} uid='u' widgetData={widgetData(initialValues)} />)
const valueOf = (name: string) => document.querySelector<HTMLInputElement>(`[id$="__${name}"]`)?.value

describe('an object in the initial values, and the schema’s defaults inside it', () => {
  it('on a create keeps the other defaults of the object', () => {
    show('POST', { storage: { size: '20Gi' } })
    expect(valueOf('storage_size')).toBe('20Gi')
    expect(valueOf('storage_class')).toBe('fast')
  })

  it('on a create leaves a value that was given empty empty', () => {
    show('POST', { storage: { class: '', size: '20Gi' } })
    expect(valueOf('storage_class')).toBe('')
  })

  it('on an edit takes only what the resource has: the default it never had is not put into the save', () => {
    show('PATCH', { storage: { size: '20Gi' } })
    expect(valueOf('storage_size')).toBe('20Gi')
    expect(valueOf('storage_class')).toBe('')
  })
})
