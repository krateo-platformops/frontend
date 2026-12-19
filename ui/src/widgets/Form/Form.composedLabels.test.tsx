// @vitest-environment jsdom
/**
 * A Form composed from child widgets (`items`, no schema) names a changed field in the
 * unsaved-changes bar by the label the child shows, not by its form key.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import Radio from '../Radio/Radio'

import Form, { type FormWidgetData } from './Form'

vi.mock('../../hooks/useHandleActions', () => ({
  useHandleAction: () => ({ handleAction: vi.fn(() => Promise.resolve()), isActionLoading: false }),
}))
vi.mock('../../components/Agentiko/agentDraft', () => ({
  useAgentDraft: () => ({ draft: null, nonce: 1 }),
}))
vi.mock('../Drawer/DrawerContext', () => ({
  useDrawerContext: () => ({ insideDrawer: false, setDrawerData: vi.fn() }),
}))
vi.mock('react-router', () => ({ useNavigate: () => vi.fn(), useSearchParams: () => [new URLSearchParams(), vi.fn()] }))
vi.mock('antd/es/app/useApp', () => ({ default: () => ({ message: {}, modal: {}, notification: { error: vi.fn(), success: vi.fn() } }) }))
vi.mock('../../components/WidgetRenderer', () => ({
  default: () => (
    <Radio
      resourcesRefs={{ items: [] }}
      uid='mode'
      widgetData={{ label: 'Colour scheme', name: 'mode', options: [{ label: 'Light', value: 'light' }, { label: 'Dark', value: 'dark' }] }}
    />
  ),
}))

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

const widgetData: FormWidgetData = {
  actions: { rest: [{ headers: [], id: 'submit', resourceRefId: 'ref', type: 'rest' }] },
  initialValues: { mode: 'light' },
  items: [{ resourceRefId: 'mode' }],
  submitActionId: 'submit',
  unsavedChangesBar: true,
}
const resourcesRefs = { items: [{ allowed: true, id: 'mode', path: '/call?name=mode', payload: {}, verb: 'GET' as const }, { id: 'ref', path: '/x', verb: 'POST' as const }] }

describe('composed Form - unsavedChangesBar', () => {
  it('names the changed field by the label its widget shows', async () => {
    render(<Form resourcesRefs={resourcesRefs as never} uid='u' widgetData={widgetData} />)
    await waitFor(() => { expect(screen.getByRole('radio', { name: 'Dark' })).toBeTruthy() })
    fireEvent.click(screen.getByRole('radio', { name: 'Dark' }))
    await waitFor(() => { expect(screen.getByText('1 unsaved change')).toBeTruthy() })
    const bar = document.querySelector('[data-form-unsaved-bar]')!
    expect(bar.textContent).toContain('Colour scheme')
    expect(bar.textContent).not.toContain('Mode')
  })
})
