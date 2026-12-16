// @vitest-environment jsdom
/**
 * `intent: agentiko` while the tenant's LLM credit is suspended: licensed and reachable, but the agent cannot take a turn, so the
 * button is drawn locked with the credit notice's words as its reason, like the unreachable lock. The credit is read once, at app
 * level (AgentikoAccess), from the `TENANT_CREDIT` RESTAction. Unreachable outranks it; no licence is the upsell, unchanged.
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeAll, describe, expect, it, vi, type Mock } from 'vitest'

import { AgentikoAccess } from '../../components/Agentiko/licence'

import Button, { type ButtonWidgetData } from './Button'

const DEFAULT_ENDPOINT = '/call?resource=restactions&name=tenant-trial'
const harness = vi.hoisted((): { endpoint?: string; fetch: Mock<(...args: unknown[]) => Promise<Response>> } => ({ endpoint: '/call?resource=restactions&name=tenant-trial', fetch: vi.fn<(...args: unknown[]) => Promise<Response>>() }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { SNOWPLOW_API_BASE_URL: 'http://sp', TENANT_CREDIT: harness.endpoint } } }) }))
vi.mock('../../transport/widgetTransport', () => ({ useWidgetTransport: () => ({ fetch: harness.fetch }) }))
const handleAction = vi.fn()
vi.mock('../../hooks/useHandleActions', () => ({ useHandleAction: () => ({ handleAction, isActionLoading: false }) }))

beforeAll(() => {
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), dispatchEvent: vi.fn(() => false), matches: false, media: query, onchange: null, removeEventListener: vi.fn(), removeListener: vi.fn() }),
    writable: true,
  })
})

afterEach(() => {
  cleanup()
  handleAction.mockClear()
  harness.fetch.mockReset()
  harness.endpoint = DEFAULT_ENDPOINT
})

const reply = (status: unknown) => {
  harness.fetch.mockImplementation(() => Promise.resolve({ json: () => Promise.resolve({ status }), ok: true, status: 200 } as unknown as Response))
}
const TRIAL = { credit: { allowanceUsd: '5.00', reason: 'trial_exhausted', state: 'suspended' } }
const MONTHLY = { credit: { allowanceUsd: '50.00', reason: 'monthly_limit', state: 'suspended', suspendedUntil: '2999-01-01T00:00:00Z' } }

const data: ButtonWidgetData = {
  actions: { navigate: [{ id: 'ask', path: '/x?ask=help', type: 'navigate' }] },
  clickActionId: 'ask',
  intent: 'agentiko',
  label: 'Ask Agentiko →',
}
const draw = (state: { licensed?: boolean; reachable?: boolean }) => (
  <AgentikoAccess checking={false} licensed={state.licensed ?? true} reachable={state.reachable ?? true}>
    <MemoryRouter>
      <App>
        <Button resourcesRefs={{ items: [] }} uid='btn' widget={{} as never} widgetData={data} />
      </App>
    </MemoryRouter>
  </AgentikoAccess>
)
const button = () => screen.getByRole('button', { name: /Ask Agentiko/ })

describe('Button, intent agentiko, against the tenant credit', () => {
  it('trial credit used up: locked, with the credit notice as its reason, reachable by keyboard', async () => {
    reply(TRIAL)
    const { container } = render(draw({}))
    await waitFor(() => { expect(button().hasAttribute('disabled')).toBe(true) })
    const stop = container.querySelector('button')!.parentElement!
    expect(stop.tabIndex).toBe(0)
    act(() => { fireEvent.mouseEnter(stop) })
    expect((await screen.findAllByText(/Credit used up|used up/i)).length).toBeGreaterThan(0)
    fireEvent.click(button())
    expect(handleAction).not.toHaveBeenCalled()
  })

  it('a monthly limit: locked as well', async () => {
    reply(MONTHLY)
    render(draw({}))
    await waitFor(() => { expect(button().hasAttribute('disabled')).toBe(true) })
  })

  it('credit active (no credit key): live', async () => {
    reply({})
    render(draw({}))
    await waitFor(() => { expect(harness.fetch).toHaveBeenCalled() })
    expect(button().hasAttribute('disabled')).toBe(false)
    fireEvent.click(button())
    expect(handleAction).toHaveBeenCalledTimes(1)
  })

  it('a failed read keeps the button live: an unreadable check never locks a working button', async () => {
    harness.fetch.mockImplementation(() => Promise.resolve({ json: () => Promise.resolve({}), ok: false, status: 500 } as unknown as Response))
    render(draw({}))
    await waitFor(() => { expect(harness.fetch).toHaveBeenCalled() })
    expect(button().hasAttribute('disabled')).toBe(false)
  })

  it('no TENANT_CREDIT configured: nothing is read, the button is live', () => {
    harness.endpoint = undefined
    render(draw({}))
    expect(harness.fetch).not.toHaveBeenCalled()
    expect(button().hasAttribute('disabled')).toBe(false)
  })

  it('unreachable outranks the credit: the unreachable reason is the one shown', async () => {
    reply(TRIAL)
    const { container } = render(draw({ reachable: false }))
    await waitFor(() => { expect(button().hasAttribute('disabled')).toBe(true) })
    act(() => { fireEvent.mouseEnter(container.querySelector('button')!.parentElement!) })
    expect((await screen.findAllByText('Agentiko isn’t available right now')).length).toBeGreaterThan(0)
  })

  it('not licensed: the locked upsell, live, whatever the credit says', () => {
    reply(TRIAL)
    render(draw({ licensed: false }))
    expect(harness.fetch).not.toHaveBeenCalled()
    expect(button().hasAttribute('disabled')).toBe(false)
  })
})
