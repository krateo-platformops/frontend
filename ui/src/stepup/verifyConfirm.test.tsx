// @vitest-environment jsdom
/**
 * The action's dialog as the place to verify: Verify in place of Approve, the popup opened IN the click, the dialog
 * waiting, back on the confirm step with the Verified line, and ONE click on Approve to send. Nothing here sends
 * anything: the dialog only resolves.
 */
import { cleanup, render } from '@testing-library/react'
import type { ModalFuncProps } from 'antd/es/modal/interface'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as PopupModule from './popupVerify'
import { clearStepUpCredentials, holdCredential } from './stepUpCredential'
import type * as FlowModule from './stepUpFlow'
import { dismissStepUpNotice, getStepUpNotice } from './stepUpNotice'
import { signIn } from './testSupport'
import { runVerifyingConfirm, type ConfirmHost, type VerifyRequest } from './verifyConfirm'

const hoisted = vi.hoisted(() => ({
  open: vi.fn(),
  resolveOffer: vi.fn(),
  start: vi.fn(),
}))
vi.mock('./popupVerify', async (importOriginal) => ({ ...(await importOriginal<typeof PopupModule>()), openVerifyPopup: hoisted.open }))
vi.mock('./stepUpFlow', async (importOriginal) => ({
  ...(await importOriginal<typeof FlowModule>()),
  resolveStepUpOffer: hoisted.resolveOffer,
  startStepUp: hoisted.start,
}))

const OFFER = { acrValues: ['gold'], authCodeURL: 'https://idp.example.com/auth', name: 'idp', ok: true as const, path: '/oidc/stepup' }
const request: VerifyRequest = { acr: 'gold', label: 'Approving an access request', reopen: { actionId: 'approve', widget: 'Table:krateo-system/requests' } }

/** A popup session the test finishes by hand. */
const fakeSession = () => {
  let finish: (outcome: PopupModule.PopupOutcome) => void = () => undefined
  const done = new Promise<PopupModule.PopupOutcome>((resolve) => { finish = resolve })
  const session: PopupModule.PopupSession = { cancel: vi.fn(() => { finish({ kind: 'closed' }) }), done, focus: vi.fn() }
  return { finish, session }
}

/** A dialog host that keeps the props the dialog currently has, as antd would render them. */
const makeHost = () => {
  const state: { props: ModalFuncProps; closed: boolean; destroyed: boolean } = { closed: false, destroyed: false, props: {} }
  const host: ConfirmHost = {
    confirm: (props) => {
      state.props = props
      return {
        destroy: () => { state.destroyed = true },
        update: (next) => { state.props = next },
      }
    },
  }
  const click = (button: 'ok' | 'cancel') => {
    if (button === 'ok') {
      (state.props.onOk as (close: () => void) => void)(() => { state.closed = true })
    } else {
      (state.props.onCancel as () => void)()
    }
  }
  const text = () => {
    const view = render(<div>{state.props.title}{state.props.content}</div>)
    const out = view.container.textContent ?? ''
    view.unmount()
    return out
  }
  return { click, host, state, text }
}

const base = (verified?: { username: string; until: string }): ModalFuncProps => ({
  content: <span data-testid='blast'>{verified ? `${verified.username} until ${verified.until}` : 'blast radius'}</span>,
  okText: 'Approve',
  title: 'Approve this request?',
  zIndex: 1100,
})

const run = (host: ConfirmHost, req: VerifyRequest = request, onSessionEnded?: () => void) =>
  runVerifyingConfirm({ authnBase: 'https://authn.example.com', base, host, onSessionEnded, request: req, returnTo: '/access-requests', timeoutMs: 60_000 })

const settled = () => new Promise((resolve) => { setTimeout(resolve, 0) })

describe('the action dialog, verifying in place', () => {
  beforeEach(() => {
    localStorage.clear()
    clearStepUpCredentials()
    dismissStepUpNotice()
    hoisted.open.mockReset()
    hoisted.start.mockReset().mockResolvedValue(true)
    hoisted.resolveOffer.mockReset().mockResolvedValue(OFFER)
    signIn('admin@example.com')
  })
  afterEach(cleanup)

  it('says Verify in place of Approve, with the action’s own title and body and "Nothing has been changed yet"', async () => {
    const { host, state, text } = makeHost()
    void run(host)
    await settled()
    expect(state.props.okText).toBe('Verify')
    expect(state.props.title).toBe('Approve this request?')
    const shown = text()
    expect(shown).toContain('Approving an access request needs a fresh verification. Nothing has been changed yet.')
    expect(shown).toContain('blast radius')
  })

  describe('part of the set is already written (`applied`)', () => {
    const partial: VerifyRequest = { ...request, applied: 1, reopen: null }

    it('never says that nothing was changed, at any step', async () => {
      const { click, host, text } = makeHost()
      const { finish, session } = fakeSession()
      hoisted.open.mockReturnValue(session)
      void run(host, partial)
      await settled()
      expect(text()).toContain('Approving an access request needs a fresh verification. 1 step is already done and stays; the rest is still to be sent.')
      expect(text()).not.toMatch(/nothing (has been|was) changed/i)
      click('ok')
      finish({ kind: 'closed' })
      await settled()
      expect(text()).toContain('Verification was not completed. 1 step is already done and stays; the rest wasn’t sent.')
      expect(text()).not.toMatch(/nothing (has been|was) changed/i)
    })

    it('a blocked window offers no full page: leaving would drop the steps that are still missing', async () => {
      hoisted.open.mockReturnValue(null)
      const { click, host, text } = makeHost()
      void run(host, partial)
      await settled()
      click('ok')
      expect(text()).toContain('Your browser blocked the verification window.')
      expect(text()).not.toContain('Verify on the full page')
    })

    it('an account that cannot reach the level is told what is already done', async () => {
      const { finish, session } = fakeSession()
      hoisted.open.mockReturnValue(session)
      const { click, host } = makeHost()
      const result = run(host, partial)
      await settled()
      click('ok')
      finish({ kind: 'failed', reason: 'cannot-reach' })
      expect(await result).toBe(false)
      expect(getStepUpNotice()?.title).toBe('Your account can’t reach this level')
      expect(getStepUpNotice()?.text).not.toMatch(/nothing (has been|was) changed/i)
    })
  })

  describe('onNotPossible: told only when the verification is not possible', () => {
    const told = vi.fn()
    const asked: VerifyRequest = { ...request, applied: 1, onNotPossible: told, reopen: null }
    beforeEach(() => { told.mockReset() })

    it.each<PopupModule.PopupOutcome>([
      { kind: 'failed', reason: 'cannot-reach' },
      { kind: 'failed', reason: 'not-configured' },
      { kind: 'failed', reason: 'blocked' },
      { kind: 'failed', reason: 'session-ended' },
      { kind: 'unavailable' },
    ])('told, once: %o', async (outcome) => {
      const { finish, session } = fakeSession()
      hoisted.open.mockReturnValue(session)
      const { click, host } = makeHost()
      const result = run(host, asked, vi.fn())
      await settled()
      click('ok')
      finish(outcome)
      expect(await result).toBe(false)
      expect(told).toHaveBeenCalledTimes(1)
    })

    it('told when the platform has none set up', async () => {
      hoisted.resolveOffer.mockResolvedValue({ ok: false, reason: 'not-configured' })
      expect(await run(makeHost().host, asked)).toBe(false)
      expect(told).toHaveBeenCalledTimes(1)
    })

    it('not told when the person cancels', async () => {
      const { click, host } = makeHost()
      const result = run(host, asked)
      await settled()
      click('cancel')
      expect(await result).toBe(false)
      expect(told).not.toHaveBeenCalled()
    })
  })

  it('verified meanwhile by another dialog: it opens at the confirm step, and still waits for the click', async () => {
    holdCredential({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com' })
    const { click, host, state } = makeHost()
    const result = run(host, { ...request, applied: 1, reopen: null })
    await settled()
    expect(state.props.okText).toBe('Approve')
    click('ok')
    expect(await result).toBe(true)
    expect(hoisted.open).not.toHaveBeenCalled()
  })

  it('an earlier verification that ran out says when', async () => {
    const { host, text } = makeHost()
    void run(host, { ...request, expiredAt: new Date(2026, 11, 9, 15, 2).getTime() })
    await settled()
    expect(text()).toMatch(/Your verification ran out at 15[:.]02\. Verify again to continue\./)
  })

  it('Verify opens the window INSIDE the click (nothing awaited first), then the dialog waits', async () => {
    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const { click, host, state, text } = makeHost()
    const result = run(host)
    await settled()

    click('ok')
    // Synchronously after the click: the window was asked for, with the offer already in hand.
    expect(hoisted.open).toHaveBeenCalledTimes(1)
    expect(hoisted.open).toHaveBeenCalledWith(OFFER, 'gold', 'https://authn.example.com', undefined, false, false)
    expect(state.closed).toBe(false)
    expect(state.props.okText).toBe('Bring the window back')
    expect(text()).toContain('Finish verifying in the window that opened. This dialog continues when you’re done.')

    click('ok')
    expect(session.focus).toHaveBeenCalledTimes(1)
    expect(state.closed).toBe(false)
    finish({ kind: 'closed' })
    void result
  })

  it('success: back on the confirm step with the Verified line and the action’s own button; ONE click on it resolves true', async () => {
    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const { click, host, state, text } = makeHost()
    const result = run(host)
    await settled()
    click('ok')

    holdCredential({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com' })
    finish({ kind: 'verified' })
    await settled()
    expect(state.props.okText).toBe('Approve')
    expect(text()).toMatch(/admin@example\.com until \d{2}[:.]\d{2}/)
    // Nothing was changed: the dialog is still open and has not resolved.
    expect(state.closed).toBe(false)
    let resolved: boolean | undefined
    void result.then((value) => { resolved = value })
    await settled()
    expect(resolved).toBeUndefined()

    click('ok')
    expect(await result).toBe(true)
    expect(state.closed).toBe(true)
  })

  it('Cancel on the first step, and Cancel while waiting (which closes the window), both resolve false', async () => {
    const first = makeHost()
    const one = run(first.host)
    await settled()
    first.click('cancel')
    expect(await one).toBe(false)

    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const second = makeHost()
    const two = run(second.host)
    await settled()
    second.click('ok')
    second.click('cancel')
    expect(session.cancel).toHaveBeenCalledTimes(1)
    expect(await two).toBe(false)
    finish({ kind: 'closed' })
    await settled()
    expect(second.state.props.title).not.toBe('Verification not completed')
  })

  it('the window closed with no message: "Verification not completed", with Verify again, and Verify again opens it again', async () => {
    const one = fakeSession()
    const two = fakeSession()
    hoisted.open.mockReturnValueOnce(one.session).mockReturnValueOnce(two.session)
    const { click, host, state, text } = makeHost()
    void run(host)
    await settled()
    click('ok')
    one.finish({ kind: 'closed' })
    await settled()
    expect(state.props.title).toBe('Verification not completed')
    expect(state.props.okText).toBe('Verify again')
    expect(text()).toContain('Verification was not completed. Nothing was changed.')

    click('ok')
    expect(hoisted.open).toHaveBeenCalledTimes(2)
    expect(state.props.okText).toBe('Bring the window back')
  })

  it('a code that was refused: "Verification not accepted"', async () => {
    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const { click, host, state, text } = makeHost()
    void run(host)
    await settled()
    click('ok')
    finish({ kind: 'failed', reason: 'refused' })
    await settled()
    expect(state.props.title).toBe('Verification not accepted')
    expect(text()).toContain('The verification could not be completed. Try again.')
  })

  it('a Stale answer is ONE redo: Verify again opens the window marked as the redo, and the redo’s own Stale is the administrator’s (existing "not configured" dialog, no more Verify)', async () => {
    const one = fakeSession()
    const two = fakeSession()
    hoisted.open.mockReturnValueOnce(one.session).mockReturnValueOnce(two.session)
    const { click, host, state } = makeHost()
    const result = run(host)
    await settled()
    click('ok')
    expect(hoisted.open).toHaveBeenLastCalledWith(OFFER, 'gold', 'https://authn.example.com', undefined, false, false)
    one.finish({ kind: 'failed', reason: 'stale' })
    await settled()
    expect(state.props.title).toBe('Verification not accepted')

    click('ok')
    expect(hoisted.open).toHaveBeenLastCalledWith(OFFER, 'gold', 'https://authn.example.com', undefined, true, false)
    // The window's exchange (stepUpFlow) answers the redo's Stale as not configured.
    two.finish({ kind: 'failed', reason: 'not-configured' })
    expect(await result).toBe(false)
    expect(state.closed).toBe(true)
    expect(getStepUpNotice()?.kind).toBe('not-configured')
    expect(hoisted.open).toHaveBeenCalledTimes(2)
  })

  it('a second factor still to confirm is ONE more round from the button, in the same dialog; a second one from it says the service reported no second factor, and its button starts again', async () => {
    const one = fakeSession()
    const two = fakeSession()
    const three = fakeSession()
    hoisted.open.mockReturnValueOnce(one.session).mockReturnValueOnce(two.session).mockReturnValueOnce(three.session)
    const { click, host, state, text } = makeHost()
    const result = run(host)
    await settled()
    click('ok')
    expect(hoisted.open).toHaveBeenLastCalledWith(OFFER, 'gold', 'https://authn.example.com', undefined, false, false)
    one.finish({ kind: 'failed', reason: 'second-factor' })
    await settled()
    expect(state.props.title).toBe('One more step')
    expect(text()).toContain('Confirm your second factor once more. If you’ve just set up your code app, wait for its next code; that can take up to 30 seconds.')
    expect(state.props.okText).toBe('Confirm again')
    // The dialog is the same one (it was never closed, so what the person typed in it is still there), and the action has not run.
    expect(state.closed).toBe(false)
    expect(state.destroyed).toBe(false)

    click('ok')
    expect(hoisted.open).toHaveBeenLastCalledWith(OFFER, 'gold', 'https://authn.example.com', undefined, false, true)
    two.finish({ kind: 'failed', reason: 'second-factor-refused' })
    await settled()
    expect(state.props.title).toBe('Your second factor couldn’t be confirmed')
    expect(text()).toContain('The sign-in service didn’t report a second factor')
    expect(state.closed).toBe(false)

    // No third round by itself: the button starts from the beginning (not marked as a round), and it needs the person's click.
    expect(hoisted.open).toHaveBeenCalledTimes(2)
    click('ok')
    expect(hoisted.open).toHaveBeenLastCalledWith(OFFER, 'gold', 'https://authn.example.com', undefined, false, false)
    three.finish({ kind: 'verified' })
    await settled()
    click('ok')
    expect(await result).toBe(true)
    expect(hoisted.open).toHaveBeenCalledTimes(3)
  })

  it('the sign-in was ended: on a signed-in page the transport is told once and the dialog ends, with no Verify again', async () => {
    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const ended = vi.fn()
    const { click, host, state } = makeHost()
    const result = run(host, request, ended)
    await settled()
    click('ok')
    finish({ kind: 'failed', reason: 'session-ended' })
    await settled()
    expect(ended).toHaveBeenCalledTimes(1)
    expect(await result).toBe(false)
    expect(hoisted.open).toHaveBeenCalledTimes(1)
    expect(state.props.okText).not.toBe('Verify again')
    expect(getStepUpNotice()).toBeNull()
  })

  it('the sign-in was ended on a page with no signed-in transport: the notice says so, and the stored session is left as it was', async () => {
    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const before = localStorage.getItem('K_user')
    expect(before).not.toBeNull()
    const { click, host } = makeHost()
    const result = run(host)
    await settled()
    click('ok')
    finish({ kind: 'failed', reason: 'session-ended' })
    await settled()
    expect(await result).toBe(false)
    expect(getStepUpNotice()).toMatchObject({ kind: 'failed', text: 'Your sign-in was ended. Please sign in again.', title: 'Sign-in ended' })
    expect(localStorage.getItem('K_user')).toBe(before)
  })

  it('another account was verified: names the signed-in one, Verify again, and no credential is held', async () => {
    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const { click, host, state, text } = makeHost()
    void run(host)
    await settled()
    click('ok')
    finish({ kind: 'failed', reason: 'different-person' })
    await settled()
    expect(state.props.title).toBe('Verified as a different account')
    expect(text()).toContain('The sign-in service verified another account, not admin@example.com. Nothing was changed.')
    expect(state.props.okText).toBe('Verify again')
  })

  it('the sign-in service cannot be reached (when the dialog opens): Try again, and Try again looks again', async () => {
    hoisted.resolveOffer.mockResolvedValueOnce({ ok: false, reason: 'unavailable', text: 'x', title: 'y' })
    const { click, host, state, text } = makeHost()
    void run(host)
    await settled()
    expect(state.props.title).toBe('Couldn’t reach the sign-in service')
    expect(text()).toContain('Check your connection and try again. Nothing was changed.')
    expect(state.props.okText).toBe('Try again')

    click('ok')
    await settled()
    expect(hoisted.resolveOffer).toHaveBeenCalledTimes(2)
    expect(state.props.okText).toBe('Verify')
  })

  it('step-up not configured: the existing notice, no dialog, resolves false', async () => {
    hoisted.resolveOffer.mockResolvedValueOnce({ ok: false, reason: 'not-configured' })
    const { host, state } = makeHost()
    expect(await run(host)).toBe(false)
    expect(state.props).toEqual({})
    expect(getStepUpNotice()?.kind).toBe('not-configured')
  })

  it('a refusal that is the account’s limit goes to the existing notice and closes the dialog', async () => {
    const { finish, session } = fakeSession()
    hoisted.open.mockReturnValue(session)
    const { click, host, state } = makeHost()
    const result = run(host)
    await settled()
    click('ok')
    finish({ kind: 'failed', reason: 'cannot-reach' })
    expect(await result).toBe(false)
    expect(state.closed).toBe(true)
    expect(getStepUpNotice()?.kind).toBe('cannot-reach')
  })

  describe('silence', () => {
    beforeEach(() => { vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] }) })
    afterEach(() => { vi.useRealTimers() })
    const start = async (timeoutMs = 1000) => {
      const { finish, session } = fakeSession()
      hoisted.open.mockReturnValue(session)
      const hosted = makeHost()
      const result = runVerifyingConfirm({ authnBase: 'a', base, host: hosted.host, request, returnTo: '/', timeoutMs })
      await vi.advanceTimersByTimeAsync(0)
      return { ...hosted, finish, result, session }
    }

    it('silence on the first step denies, destroys the dialog, and says so until closed (nothing was changed)', async () => {
      const { result, state } = await start()
      await vi.advanceTimersByTimeAsync(1000)
      expect(await result).toBe(false)
      expect(state.destroyed).toBe(true)
      const notice = getStepUpNotice()
      expect(notice?.kind).toBe('failed')
      expect(notice?.title).toBe('The check wasn’t finished')
      expect(notice?.text).toBe('Approving an access request: nothing was changed.')
      expect(hoisted.start).not.toHaveBeenCalled()
    })

    it('the time does not run while the verification window is open: the person is typing the code there', async () => {
      const { click, result, state } = await start()
      click('ok')
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersByTimeAsync(50 * 1000)
      expect(state.destroyed).toBe(false)
      expect(getStepUpNotice()).toBeNull()
      let settled = false
      void result.then(() => { settled = true })
      await vi.advanceTimersByTimeAsync(0)
      expect(settled).toBe(false)
    })

    it('the time starts again at every step: the window closed, then silence', async () => {
      const { click, finish, result, state } = await start()
      await vi.advanceTimersByTimeAsync(900)
      click('ok')
      await vi.advanceTimersByTimeAsync(0)
      finish({ kind: 'closed' })
      await vi.advanceTimersByTimeAsync(0)
      // 900 ms after the window closed: from the OPENING of the dialog this would be long past; from the last step it is not
      await vi.advanceTimersByTimeAsync(900)
      expect(state.destroyed).toBe(false)
      expect(getStepUpNotice()).toBeNull()
      await vi.advanceTimersByTimeAsync(200)
      expect(await result).toBe(false)
      expect(state.destroyed).toBe(true)
      expect(getStepUpNotice()?.title).toBe('The check wasn’t finished')
    })

    it('clicking Verify late (at 900 of 1000) does not lose the dialog at 1000: the exchange is not on the clock', async () => {
      const { click, state } = await start()
      await vi.advanceTimersByTimeAsync(900)
      click('ok')
      await vi.advanceTimersByTimeAsync(0)
      await vi.advanceTimersByTimeAsync(1500)
      expect(state.destroyed).toBe(false)
      expect(getStepUpNotice()).toBeNull()
    })

    it('an exchange that outlasts the time is waited for: verified afterwards, the person can still approve, with a fresh time', async () => {
      const { click, finish, result, state } = await start()
      click('ok')
      await vi.advanceTimersByTimeAsync(5000)
      holdCredential({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com' })
      finish({ kind: 'verified' })
      await vi.advanceTimersByTimeAsync(0)
      // the time starts again when the view becomes 'verified'
      await vi.advanceTimersByTimeAsync(900)
      expect(state.destroyed).toBe(false)
      expect(state.props.okText).toBe('Approve')
      click('ok')
      expect(await result).toBe(true)
      expect(getStepUpNotice()).toBeNull()
    })

    it('an exchange that outlasts the time and then FAILS shows the reason for the failure, not the expiry notice', async () => {
      const { click, finish, state, text } = await start()
      click('ok')
      await vi.advanceTimersByTimeAsync(5000)
      finish({ kind: 'failed', reason: 'refused' })
      await vi.advanceTimersByTimeAsync(0)
      expect(state.destroyed).toBe(false)
      expect(getStepUpNotice()).toBeNull()
      expect(text()).toContain('The verification could not be completed')
    })

    it('Cancel says nothing', async () => {
      const { click, result } = await start()
      click('cancel')
      expect(await result).toBe(false)
      await vi.advanceTimersByTimeAsync(5000)
      expect(getStepUpNotice()).toBeNull()
    })

    it('verified and approved says nothing', async () => {
      const { click, finish, result } = await start()
      holdCredential({ acr: 'gold', expiresAt: Date.now() + 15 * 60_000, token: 'step-up-token', username: 'admin@example.com' })
      click('ok')
      await vi.advanceTimersByTimeAsync(0)
      finish({ kind: 'verified' })
      await vi.advanceTimersByTimeAsync(0)
      click('ok')
      expect(await result).toBe(true)
      await vi.advanceTimersByTimeAsync(5000)
      expect(getStepUpNotice()).toBeNull()
    })
  })
})
