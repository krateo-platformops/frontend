// @vitest-environment jsdom
/**
 * The same dialog on the REAL antd modal, with the real popup tracker: Verify keeps the dialog open and opens the
 * window inside the click; the message brings the dialog back to the confirm step with the Verified line; ONE click
 * on Approve resolves. (verifyConfirm.test.tsx drives the steps with a stand-in host; this pins what antd does with
 * the buttons.)
 */
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { App } from 'antd'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { resetPopupForTests, STEP_UP_MESSAGE } from './popupVerify'
import { clearStepUpCredentials } from './stepUpCredential'
import { signIn, stepUpToken } from './testSupport'
import { runVerifyingConfirm, type ConfirmHost } from './verifyConfirm'

const OIDC = {
  extensions: { authCodeURL: 'https://idp.example.com/auth', stepUpAuthCodeURL: 'https://idp.example.com/auth?acr_values=gold', stepUpPath: '/oidc/stepup' },
  kind: 'oidc',
  name: 'idp',
  path: '/oidc/login',
}

let host: ConfirmHost | undefined
const Capture = () => {
  const { modal } = App.useApp()
  host = modal
  return null
}

const fakePopup = () => ({ close: vi.fn(), closed: false, focus: vi.fn(), location: { href: '' } })

describe('the verifying dialog on the real antd modal', () => {
  beforeEach(() => {
    localStorage.clear()
    clearStepUpCredentials()
    resetPopupForTests()
    signIn('admin@example.com')
    vi.stubGlobal('matchMedia', (query: string) => ({ addEventListener: vi.fn(), addListener: vi.fn(), matches: false, media: query, removeEventListener: vi.fn(), removeListener: vi.fn() }))
  })
  afterEach(() => {
    cleanup()
    vi.unstubAllGlobals()
  })

  it('Verify opens the window in the click and keeps the dialog; the code brings back Approve with the Verified line; one click resolves', async () => {
    const popup = fakePopup()
    const open = vi.fn(() => popup)
    vi.stubGlobal('open', open)
    vi.stubGlobal('fetch', vi.fn((input: string) => Promise.resolve(input.endsWith('/strategies')
      ? new Response(JSON.stringify([OIDC]), { status: 200 })
      : new Response(JSON.stringify({ accessToken: stepUpToken('admin@example.com') }), { status: 200 }))))
    render(<App><Capture /></App>)

    const result = runVerifyingConfirm({
      authnBase: 'https://authn.example.com',
      base: (verified) => ({ content: <p>{verified ? `Verified as ${verified.username}` : 'the body'}</p>, okText: 'Approve', title: 'Approve this request?' }),
      host: host as ConfirmHost,
      request: { acr: 'gold', label: 'Approving an access request', reopen: null },
      returnTo: '/',
      timeoutMs: 60_000,
    })

    const verify = await screen.findByRole('button', { name: 'Verify' })
    expect(screen.getByText('the body')).toBeTruthy()
    expect(screen.queryByRole('button', { name: 'Approve' })).toBeNull()

    // ONE click event; the window is there when it returns, with nothing awaited in between.
    fireEvent.click(verify)
    expect(open).toHaveBeenCalledTimes(1)
    expect(await screen.findByText(/Finish verifying in the window that opened/)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Bring the window back' })).toBeTruthy()
    // The dialog is still there: antd did not close it on the click.
    expect(screen.getAllByText('Approve this request?').length).toBeGreaterThan(0)

    await waitFor(() => { expect(popup.location.href).toContain('state=stepup.') })
    const state = new URL(popup.location.href).searchParams.get('state')
    await act(async () => {
      window.dispatchEvent(new MessageEvent('message', { data: { code: 'c', state, type: STEP_UP_MESSAGE }, origin: window.location.origin, source: popup as unknown as MessageEventSource }))
      await Promise.resolve()
    })

    const approve = await screen.findByRole('button', { name: 'Approve' })
    expect(screen.getByText('Verified as admin@example.com')).toBeTruthy()
    let settled: boolean | undefined
    void result.then((value) => { settled = value })
    await act(async () => { await Promise.resolve() })
    expect(settled).toBeUndefined()

    fireEvent.click(approve)
    expect(await result).toBe(true)
  })

  it('Cancel after the window opened closes it and resolves false', async () => {
    const popup = fakePopup()
    vi.stubGlobal('open', vi.fn(() => popup))
    vi.stubGlobal('fetch', vi.fn(() => Promise.resolve(new Response(JSON.stringify([OIDC]), { status: 200 }))))
    render(<App><Capture /></App>)
    const result = runVerifyingConfirm({
      authnBase: 'https://authn.example.com',
      base: () => ({ okText: 'Approve', title: 'Approve this request?' }),
      host: host as ConfirmHost,
      request: { acr: 'gold', reopen: null },
      returnTo: '/',
      timeoutMs: 60_000,
    })
    fireEvent.click(await screen.findByRole('button', { name: 'Verify' }))
    await screen.findByRole('button', { name: 'Bring the window back' })
    fireEvent.click(screen.getByRole('button', { name: 'Cancel' }))
    expect(await result).toBe(false)
    expect(popup.close).toHaveBeenCalled()
  })

  it('a busy sign-in service: the dialog stays with the action, Try again unlocks after the wait, and a later success sends on ONE click', async () => {
    vi.spyOn(Math, 'random').mockReturnValue(0)
    const popups = [fakePopup(), fakePopup()]
    const open = vi.fn().mockReturnValueOnce(popups[0]).mockReturnValueOnce(popups[1])
    vi.stubGlobal('open', open)
    let exchanges = 0
    vi.stubGlobal('fetch', vi.fn((input: string) => {
      if (input.endsWith('/strategies')) { return Promise.resolve(new Response(JSON.stringify([OIDC]), { status: 200 })) }
      exchanges += 1
      return Promise.resolve(exchanges === 1
        ? new Response(JSON.stringify({ details: { causes: [{ message: 'raw text', reason: 'SignInLimitReached' }] } }), { headers: { 'Retry-After': '1' }, status: 503 })
        : new Response(JSON.stringify({ accessToken: stepUpToken('admin@example.com') }), { status: 200 }))
    }))
    render(<App><Capture /></App>)
    const settled = vi.fn()
    void runVerifyingConfirm({
      authnBase: 'https://authn.example.com',
      base: () => ({ okText: 'Approve', title: 'Approve this request?' }),
      host: host as ConfirmHost,
      request: { acr: 'gold', reopen: null },
      returnTo: '/',
      timeoutMs: 60_000,
    }).then(settled)
    const answer = async (popup: ReturnType<typeof fakePopup>) => {
      await waitFor(() => { expect(popup.location.href).toContain('state=stepup.') })
      const state = new URL(popup.location.href).searchParams.get('state')
      act(() => { window.dispatchEvent(new MessageEvent('message', { data: { code: 'c', state, type: STEP_UP_MESSAGE }, origin: window.location.origin, source: popup as unknown as MessageEventSource })) })
    }

    fireEvent.click(await screen.findByRole('button', { name: 'Verify' }))
    await answer(popups[0])
    const tryAgain = await screen.findByRole<HTMLButtonElement>('button', { name: 'Try again' })
    expect(screen.getByText('Too many people are signing in right now. Try again in a few seconds.')).toBeTruthy()
    expect(screen.getByText('You can try again in 1 second.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('raw text')
    expect(tryAgain.disabled).toBe(true)
    await waitFor(() => { expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Try again' }).disabled).toBe(false) }, { timeout: 3000 })
    // Nothing went on by itself.
    expect(open).toHaveBeenCalledTimes(1)
    expect(settled).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(open).toHaveBeenCalledTimes(2)
    // The lock does not stay behind in the next steps.
    expect((await screen.findByRole<HTMLButtonElement>('button', { name: 'Bring the window back' })).disabled).toBe(false)
    await answer(popups[1])
    fireEvent.click(await screen.findByRole('button', { name: 'Approve' }))
    await waitFor(() => { expect(settled).toHaveBeenCalledTimes(1) })
    expect(settled).toHaveBeenCalledWith(true)
    vi.mocked(Math.random).mockRestore()
  })
})
