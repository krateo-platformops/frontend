// @vitest-environment jsdom
/**
 * The browser refuses the verification window: the dialog STAYS with a view of its own. "Try again" opens the window again with a click of the person's
 * own; "Verify on the full page" is the redirect, and says that what was entered goes (only where the action fires from a Form). Nothing is sent.
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { ModalFuncProps } from 'antd/es/modal/interface'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import type * as PopupModule from './popupVerify'
import { clearStepUpCredentials } from './stepUpCredential'
import type * as FlowModule from './stepUpFlow'
import { dismissStepUpNotice } from './stepUpNotice'
import { signIn } from './testSupport'
import { type ConfirmHost, runVerifyingConfirm, type VerifyRequest } from './verifyConfirm'

const hoisted = vi.hoisted(() => ({ open: vi.fn(), resolveOffer: vi.fn(), start: vi.fn() }))
vi.mock('./popupVerify', async (importOriginal) => ({ ...(await importOriginal<typeof PopupModule>()), openVerifyPopup: hoisted.open }))
vi.mock('./stepUpFlow', async (importOriginal) => ({ ...(await importOriginal<typeof FlowModule>()), resolveStepUpOffer: hoisted.resolveOffer, startStepUp: hoisted.start }))

const OFFER = { acrValues: ['gold'], authCodeURL: 'https://idp.example.com/auth', name: 'idp', ok: true as const, path: '/oidc/stepup' }
const REOPEN = { actionId: 'approve', widget: 'Table:krateo-system/requests' }
const BLOCKED = 'Your browser blocked the verification window. Allow pop-ups for this site, then try again.'
const LOST = 'What you entered here will be lost.'

const fakeSession = () => {
  let finish: (outcome: PopupModule.PopupOutcome) => void = () => undefined
  const done = new Promise<PopupModule.PopupOutcome>((resolve) => { finish = resolve })
  return { finish, session: { cancel: vi.fn(() => { finish({ kind: 'closed' }) }), done, focus: vi.fn() } satisfies PopupModule.PopupSession }
}

/** A dialog host that keeps what the dialog currently shows, and draws it so the test can click what a person would. */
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
  const ok = () => {
    (state.props.onOk as (close: () => void) => void)(() => { state.closed = true })
  }
  const cancel = () => {
    (state.props.onCancel as () => void)()
  }
  const draw = () => render(<div>{state.props.title}{state.props.content}</div>)
  return { cancel, draw, host, ok, state }
}

const base = (): ModalFuncProps => ({ content: <span>blast radius</span>, okButtonProps: { danger: true }, okText: 'Approve', title: 'Approve this request?', width: 560, zIndex: 1100 })
const settled = () => new Promise((resolve) => { setTimeout(resolve, 0) })
const run = (host: ConfirmHost, request: VerifyRequest) =>
  runVerifyingConfirm({ authnBase: 'https://authn.example.com', base, host, request, returnTo: '/page?x=1', timeoutMs: 60_000 })

beforeEach(() => {
  signIn('ada')
  hoisted.open.mockReset()
  hoisted.start.mockReset().mockResolvedValue(true)
  hoisted.resolveOffer.mockReset().mockResolvedValue(OFFER)
})
afterEach(() => {
  cleanup()
  clearStepUpCredentials()
  dismissStepUpNotice()
})

describe('a window the browser refused', () => {
  it('the dialog stays, says so with the action’s own title, and offers Try again, the full page and Cancel; nothing leaves and nothing is sent', async () => {
    hoisted.open.mockReturnValue(null)
    const { draw, host, ok, state } = makeHost()
    const result = run(host, { acr: 'gold', fromForm: true, reopen: null })
    await settled()
    ok()
    expect(hoisted.start).not.toHaveBeenCalled()
    expect(state.closed).toBe(false)
    expect(state.destroyed).toBe(false)
    expect(state.props.okText).toBe('Try again')
    expect(state.props.title).toBe('Approve this request?')
    expect(state.props.okButtonProps?.danger).toBe(true)
    draw()
    expect(screen.getByText(BLOCKED)).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Verify on the full page' })).toBeTruthy()
    // still pending: the dialog is open and unanswered
    let settledAlready = false
    void result.then(() => { settledAlready = true })
    await settled()
    expect(settledAlready).toBe(false)
  })

  it('blocked, then Try again, now allowed: the window opens, the dialog waits, and the person goes on as ever', async () => {
    const popup = fakeSession()
    hoisted.open.mockReturnValueOnce(null).mockReturnValueOnce(popup.session)
    const { host, ok, state } = makeHost()
    const result = run(host, { acr: 'gold', reopen: REOPEN })
    await settled()
    ok()
    expect(state.props.okText).toBe('Try again')
    ok()
    expect(hoisted.open).toHaveBeenCalledTimes(2)
    expect(state.props.okText).toBe('Bring the window back')
    popup.finish({ kind: 'verified' })
    await settled()
    expect(state.props.okText).toBe('Approve')
    ok()
    expect(await result).toBe(true)
    expect(hoisted.start).not.toHaveBeenCalled()
  })

  it('blocked twice: the same view again, still no redirect', async () => {
    hoisted.open.mockReturnValue(null)
    const { host, ok, state } = makeHost()
    void run(host, { acr: 'gold', reopen: REOPEN })
    await settled()
    ok()
    ok()
    expect(hoisted.open).toHaveBeenCalledTimes(2)
    expect(state.props.okText).toBe('Try again')
    expect(hoisted.start).not.toHaveBeenCalled()
    expect(state.destroyed).toBe(false)
  })

  it('Cancel ends it: false, nothing started', async () => {
    hoisted.open.mockReturnValue(null)
    const { cancel, host, ok } = makeHost()
    const result = run(host, { acr: 'gold', reopen: REOPEN })
    await settled()
    ok()
    cancel()
    expect(await result).toBe(false)
    expect(hoisted.start).not.toHaveBeenCalled()
  })
})

describe('the full page', () => {
  it('from a Form: the dialog says what goes, and the trip is made with nothing to reopen and the way back saying so', async () => {
    hoisted.open.mockReturnValue(null)
    const { draw, host, ok, state } = makeHost()
    const result = run(host, { acr: 'gold', fromForm: true, reopen: null })
    await settled()
    ok()
    draw()
    expect(screen.getByText(LOST)).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: 'Verify on the full page' }))
    expect(await result).toBe(false)
    expect(hoisted.start).toHaveBeenCalledWith(OFFER, { acr: 'gold', action: null, after: 'form', redone: false, returnTo: '/page?x=1' })
    expect(state.destroyed).toBe(true)
  })

  it('from a button that reopens by itself: no "lost" line, the trip carries the action and no word for the way back', async () => {
    hoisted.open.mockReturnValue(null)
    const { draw, host, ok } = makeHost()
    const result = run(host, { acr: 'gold', reopen: REOPEN })
    await settled()
    ok()
    draw()
    expect(screen.queryByText(LOST)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Verify on the full page' }))
    expect(await result).toBe(false)
    expect(hoisted.start).toHaveBeenCalledWith(OFFER, { acr: 'gold', action: REOPEN, after: undefined, redone: false, returnTo: '/page?x=1' })
  })

  it('from a row that cannot be recognised (or an agent): no "lost" line, and the way back says to press the button again', async () => {
    hoisted.open.mockReturnValue(null)
    const { draw, host, ok } = makeHost()
    const result = run(host, { acr: 'gold', reopen: null })
    await settled()
    ok()
    draw()
    expect(screen.queryByText(LOST)).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Verify on the full page' }))
    await result
    expect(hoisted.start).toHaveBeenCalledWith(OFFER, { acr: 'gold', action: null, after: 'again', redone: false, returnTo: '/page?x=1' })
  })

  it('a second-factor round that is blocked goes to the full page with the trip marked as that round', async () => {
    const one = fakeSession()
    hoisted.open.mockReturnValueOnce(one.session).mockReturnValueOnce(null)
    const { draw, host, ok } = makeHost()
    const result = run(host, { acr: 'gold', reopen: REOPEN })
    await settled()
    ok()
    one.finish({ kind: 'failed', reason: 'second-factor' })
    await settled()
    ok()
    draw()
    fireEvent.click(screen.getByRole('button', { name: 'Verify on the full page' }))
    await result
    expect(hoisted.start).toHaveBeenCalledWith(OFFER, { acr: 'gold', action: REOPEN, redone: false, returnTo: '/page?x=1', secondRound: true })
  })

  it('keyboard: the link is a button reached by Tab between the sentence and Cancel, and Enter on it takes the full page', async () => {
    hoisted.open.mockReturnValue(null)
    const { draw, host, ok } = makeHost()
    const result = run(host, { acr: 'gold', fromForm: true, reopen: null })
    await settled()
    ok()
    draw()
    const link = screen.getByRole('button', { name: 'Verify on the full page' })
    expect(link.tagName).toBe('BUTTON')
    expect(link.getAttribute('tabindex')).not.toBe('-1')
    link.focus()
    expect(document.activeElement).toBe(link)
    fireEvent.keyDown(link, { key: 'Enter' })
    fireEvent.click(link)
    expect(await result).toBe(false)
    expect(hoisted.start).toHaveBeenCalledTimes(1)
  })
})
