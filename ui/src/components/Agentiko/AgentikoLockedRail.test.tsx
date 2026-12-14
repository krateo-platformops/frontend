// @vitest-environment jsdom
/** The locked rail: Activate licence (shown unless the portal says the person may not), Ask your administrator with a note to copy; what stays free is said. */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const harness = vi.hoisted(() => ({ endpoint: undefined as string | undefined, fetch: vi.fn() }))
vi.mock('../../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { LICENCE_ACCESS: harness.endpoint, SNOWPLOW_API_BASE_URL: 'http://sp' } } }) }))
vi.mock('../../transport/widgetTransport', () => ({ useWidgetTransport: () => ({ fetch: harness.fetch }) }))

import AgentikoLockedRail from './AgentikoLockedRail'

afterEach(() => {
  cleanup()
  harness.endpoint = undefined
  harness.fetch.mockReset()
})

const reply = (body: unknown, ok = true) => { harness.fetch.mockImplementation(() => Promise.resolve({ json: () => Promise.resolve(body), ok, status: ok ? 200 : 500 })) }
const rail = () => render(<AgentikoLockedRail onClose={vi.fn()} open sheet={false} width={380} />)

describe('AgentikoLockedRail', () => {
  it('offers both Activate licence and Ask your administrator, and says the rest of the portal stays available', () => {
    rail()
    expect(screen.getByRole('link', { name: 'Activate licence' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Ask your administrator' }).getAttribute('aria-expanded')).toBe('false')
    expect(document.body.textContent).toContain('The rest of the portal is open source and stays fully available.')
  })

  it('opens a note the person can send, and copies it', () => {
    document.execCommand = vi.fn(() => true)
    rail()
    fireEvent.click(screen.getByRole('button', { name: 'Ask your administrator' }))
    const card = screen.getByTestId('agentiko-ask-admin')
    expect(card.textContent).toContain('could you enable Agentiko on our platform?')
    expect(card.textContent).toContain('https://')
    fireEvent.click(screen.getByRole('button', { name: 'Copy note' }))
    expect(screen.getByRole('button', { name: 'Note copied' })).toBeTruthy()
  })
})

describe('who is shown Activate licence', () => {
  it('a person the portal says definitely may not: no Activate licence, the note is open and says why', async () => {
    harness.endpoint = '/call?resource=restactions&name=agentiko-licence-access'
    reply({ status: { allowed: false, evaluated: true } })
    rail()
    await waitFor(() => { expect(screen.queryByRole('link', { name: 'Activate licence' })).toBeNull() })
    expect(screen.getByTestId('agentiko-admin-only').textContent).toContain('Only a platform administrator')
    expect(screen.getByTestId('agentiko-ask-admin')).toBeTruthy()
  })

  it('a person who may: the button stays', async () => {
    harness.endpoint = '/call?x'
    reply({ status: { allowed: true, evaluated: true } })
    rail()
    await waitFor(() => { expect(harness.fetch).toHaveBeenCalled() })
    expect(screen.getByRole('link', { name: 'Activate licence' })).toBeTruthy()
  })

  it('a review that could not be made, a failed read and no endpoint all keep the button', async () => {
    harness.endpoint = '/call?x'
    reply({ status: { allowed: false, evaluated: false } })
    const first = rail()
    await waitFor(() => { expect(harness.fetch).toHaveBeenCalledTimes(1) })
    expect(screen.getByRole('link', { name: 'Activate licence' })).toBeTruthy()
    first.unmount()
    reply({}, false)
    const second = rail()
    await waitFor(() => { expect(harness.fetch).toHaveBeenCalledTimes(2) })
    expect(screen.getByRole('link', { name: 'Activate licence' })).toBeTruthy()
    second.unmount()
    harness.endpoint = undefined
    harness.fetch.mockClear()
    rail()
    expect(harness.fetch).not.toHaveBeenCalled()
    expect(screen.getByRole('link', { name: 'Activate licence' })).toBeTruthy()
  })
})
