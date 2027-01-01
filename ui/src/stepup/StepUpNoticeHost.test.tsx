// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { App } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { dismissStepUpNotice, showStepUpNotice } from './stepUpNotice'
import StepUpNoticeHost from './StepUpNoticeHost'

vi.mock('../context/ConfigContext', () => ({ useConfigContext: () => ({ config: { api: { AUTHN_API_BASE_URL: 'https://authn.example.com' } } }) }))
const resolved = vi.fn()
const started = vi.fn(() => Promise.resolve(true))
vi.mock('./stepUpFlow', () => ({
  resolveStepUpOffer: (...args: unknown[]) => { resolved(...args); return Promise.resolve({ ok: true, path: '/oidc/stepup' }) },
  startStepUp: (...args: unknown[]) => (started as (...rest: unknown[]) => Promise<boolean>)(...args),
}))

const mount = () => render(<App><StepUpNoticeHost /></App>)

describe('the step-up notices', () => {
  beforeEach(() => {
    dismissStepUpNotice()
    resolved.mockClear()
    started.mockClear()
  })
  afterEach(cleanup)

  it.each([
    ['not-configured', 'Elevated access is not configured', 'This action requires elevated authentication, but it is not set up on this cluster. Signing in again will not help. Ask an administrator to configure step-up authentication.'],
    ['different-person', 'Verified as a different person', 'You came back from the sign-in provider as someone other than the person signed in here. The verification was discarded and nothing was changed.'],
    ['cannot-reach', 'Your account can’t reach this level', 'The sign-in provider finished, but didn’t confirm the level this action needs. Trying again won’t change that. Ask an administrator to set up the stronger sign-in for your account. Nothing was changed.'],
  ] as const)('%s is a dead end with Close only', async (kind, title, text) => {
    mount()
    act(() => { showStepUpNotice({ kind }) })
    expect(await screen.findByText(title)).toBeTruthy()
    expect(screen.getByText(text)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Verify again' })).toBeNull()
    await userEvent.click(screen.getByRole('button', { name: 'Close' }))
    await waitFor(() => { expect(screen.queryByText(title)).toBeNull() })
    expect(started).not.toHaveBeenCalled()
  })

  it('"took too long" offers Verify again, which repeats the trip, and Cancel, which does not', async () => {
    mount()
    const retry = { acr: 'gold', action: null, returnTo: '/access-requests' }
    act(() => { showStepUpNotice({ kind: 'stale', retry }) })
    expect(await screen.findByText('The verification took too long')).toBeTruthy()
    await userEvent.click(screen.getByRole('button', { name: 'Verify again' }))
    await waitFor(() => { expect(started).toHaveBeenCalledWith(expect.objectContaining({ ok: true }), retry) })

    act(() => { showStepUpNotice({ kind: 'stale', retry }) })
    started.mockClear()
    await userEvent.click(await screen.findByRole('button', { name: 'Cancel' }))
    expect(started).not.toHaveBeenCalled()
  })

  it('a return that matched nothing is a toast, not a dialog', async () => {
    mount()
    act(() => { showStepUpNotice({ kind: 'not-used' }) })
    expect(await screen.findByText('Verification not used')).toBeTruthy()
    expect(screen.queryByRole('dialog')).toBeNull()
  })

  it('an authn failure shows its own classified words', async () => {
    mount()
    act(() => { showStepUpNotice({ kind: 'failed', text: 'authn is down', title: 'Sign-in failed' }) })
    expect(await screen.findByText('Sign-in failed')).toBeTruthy()
    expect(screen.getByText('authn is down')).toBeTruthy()
  })

  it('a busy sign-in service: Try again is locked with the seconds left, repeats the same trip once pressed, and never by itself', async () => {
    mount()
    const retry = { acr: 'gold', action: { actionId: 'approve', widget: 'Table:krateo-system/requests' }, returnTo: '/access-requests' }
    act(() => { showStepUpNotice({ kind: 'busy', retry, retryAt: Date.now() + 900, text: 'Too busy just now', title: 'Verification not completed' }) })
    expect(await screen.findByText('Too busy just now')).toBeTruthy()
    const button = () => screen.getByRole<HTMLButtonElement>('button', { name: 'Try again' })
    expect(button().disabled).toBe(true)
    expect(screen.getByText('You can try again in 1 second.')).toBeTruthy()
    await waitFor(() => { expect(button().disabled).toBe(false) }, { timeout: 3000 })
    expect(started).not.toHaveBeenCalled()
    await userEvent.click(button())
    await waitFor(() => { expect(started).toHaveBeenCalledWith(expect.objectContaining({ ok: true }), retry) })
    expect(started).toHaveBeenCalledTimes(1)
    await waitFor(() => { expect(screen.queryByText('Too busy just now')).toBeNull() })
  })
})
