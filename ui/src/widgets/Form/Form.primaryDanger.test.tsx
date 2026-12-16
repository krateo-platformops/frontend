// @vitest-environment jsdom
/** `buttonConfig.primary.danger`: a destructive submit is drawn as antd's danger button. */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction: vi.fn(() => Promise.resolve()), isActionLoading: false }) }))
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
  globalThis.ResizeObserver = class {
    disconnect = noop
    observe = noop
    unobserve = noop
  }
})
afterEach(() => { cleanup() })

const data = (primary: NonNullable<FormWidgetData['buttonConfig']>['primary']): FormWidgetData => ({
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  buttonConfig: { primary },
  schema: { properties: { reason: { title: 'Reason', type: 'string' } }, type: 'object' },
  submitActionId: 'submit',
})
const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Reject' })

describe('Form: buttonConfig.primary.danger', () => {
  it('draws the primary as an antd danger button', () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data({ danger: true, label: 'Reject' })} />)
    expect(button().className).toContain('ant-btn-dangerous')
  })

  it('CONTROL: absent or false it is not', () => {
    for (const primary of [{ label: 'Reject' }, { danger: false, label: 'Reject' }]) {
      const { unmount } = render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data(primary)} />)
      expect(button().className).not.toContain('ant-btn-dangerous')
      unmount()
    }
  })

  it('marks the button only: it asks nothing and is not disabled', () => {
    render(<Form resourcesRefs={{ items: [] }} uid='u' widgetData={data({ danger: true, label: 'Reject' })} />)
    expect(button().disabled).toBe(false)
    expect(document.querySelector('[data-form-typed-confirmation]')).toBeNull()
  })
})
