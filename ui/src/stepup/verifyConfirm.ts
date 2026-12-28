/**
 * The action's own confirm dialog, turned into the place where the person verifies.
 *
 * A gated write with no valid credential does not get a separate "verification required" prompt: the confirm that
 * would have said Approve says Verify. Verify opens the sign-in service's code step in a popup (popupVerify.ts),
 * the dialog waits, and when the service is done it returns to the confirm step with the Verified line; the
 * person's own click on Approve is what sends. Nothing is sent by the dialog going from step to step.
 *
 * Resolves `true` only for that click on Approve with a verification held, and `false` for everything else (Cancel,
 * a dead end, silence, a trip to the provider by redirect when the browser refused the window).
 */
import type { ModalFuncProps } from 'antd/es/modal/interface'

import type { VerifiedAs } from '../hooks/confirmModalProps'
import { getLocale, t } from '../i18n'
import { getUserInfo } from '../utils/getUserInfo'

import { openVerifyPopup, type PopupSession } from './popupVerify'
import { credentialStatus } from './stepUpCredential'
import { noticeForNoOffer, resolveStepUpOffer, startStepUp, type StepUpOffer } from './stepUpFlow'
import { verifiedLineOf } from './stepUpGate'
import { showStepUpNotice } from './stepUpNotice'
import { afterOf, type PendingAction } from './stepUpPending'
import { showTimeoutNotice } from './timeoutNotice'
import { type VerifyView, verifyDialogProps } from './verifyDialogProps'

/** What the confirm needs to know to offer Verify. */
export interface VerifyRequest {
  acr: string
  /** The list entry's label, for the sentence. */
  label?: string
  /** When an earlier verification ran out. */
  expiredAt?: number
  /** What to reopen if the verification has to go by redirect (the browser refused the window); null where the origin cannot be reopened. */
  reopen: PendingAction | null
  /** The action fires from a Form (hooks/actionStepUp.ts fromFormOf): the blocked view says that going to the full page loses what was entered, and the way back says nothing was kept. */
  fromForm?: boolean
}

/** The part of antd's `modal` this needs. */
export interface ConfirmHost {
  confirm: (props: ModalFuncProps) => { destroy: () => void; update: (props: ModalFuncProps) => void }
}

export const runVerifyingConfirm = async ({ authnBase, base, host, onSessionEnded, request, returnTo, timeoutMs, typed }: {
  authnBase: string
  /**
   * What the transport in context does when the exchange says the sign-in was ended: a signed-in page raises its sign-in
   * surface. Absent on a public page, where the dialog only says so.
   */
  onSessionEnded?: () => void
  /** The action's own confirm props (title, body, the Approve button); with the Verified line once verified. */
  base: (verified?: VerifiedAs) => ModalFuncProps
  host: ConfirmHost
  request: VerifyRequest
  returnTo: string
  timeoutMs: number
  /** The confirmation's typed-name gate, if it has one: typing re-renders the dialog so OK follows the match. */
  typed?: { refresh?: () => void }
}): Promise<boolean> => {
  let offer: StepUpOffer = await resolveStepUpOffer(authnBase)
  if (!offer.ok && offer.reason === 'not-configured') {
    showStepUpNotice(noticeForNoOffer(offer))
    return false
  }

  return new Promise<boolean>((resolve) => {
    let settled = false
    let view: VerifyView = offer.ok ? 'needs' : 'unreachable'
    let session: PopupSession | null = null
    const live: { timer?: ReturnType<typeof setTimeout>; instance?: ReturnType<ConfirmHost['confirm']> } = {}
    let username: string | undefined
    // A `StaleAuthentication` earns ONE redo: the next window is made as that redo, and a second Stale from it is the
    // administrator's (stepUpFlow.exchangeStepUpCode), never another "Verify again".
    let stale = false
    // A `SecondFactorRequired` earns ONE more round, the same way: the dialog stays open (what was typed in it with it), and a second
    // one from that round is told the service did not report a second factor, with a button that starts again from the beginning.
    let secondRound = false
    const handlers = { cancel: () => undefined as void, fullPage: () => undefined as void, ok: (_close: () => void) => undefined as void }

    const render = (): ModalFuncProps => {
      const status = credentialStatus(request.acr, getUserInfo().username)
      const verified = view === 'verified' && status.state === 'valid' ? verifiedLineOf(status.credential, getLocale()) : undefined
      return verifyDialogProps(view, base(verified), { expiredAt: request.expiredAt, fromForm: request.fromForm, label: request.label, locale: getLocale(), username }, {
        onCancel: () => { handlers.cancel() },
        onFullPage: () => { handlers.fullPage() },
        onOk: (close) => { handlers.ok(close) },
      })
    }
    const settle = (value: boolean) => {
      if (settled) { return }
      settled = true
      clearTimeout(live.timer)
      resolve(value)
    }
    // Deny on silence, like every other confirm: an unanswered dialog does not hold the next action hostage. The five minutes run from the
    // person's LAST step, not from the dialog's opening: every view the dialog shows starts them again, and they do not run while the verification
    // window is open (the person is typing the code there; closing the window shows 'closed', which starts them again).
    const arm = (next: VerifyView) => {
      clearTimeout(live.timer)
      if (next === 'waiting') { return }
      live.timer = setTimeout(() => {
        if (settled) { return }
        session?.cancel()
        live.instance?.destroy()
        settle(false)
        // Said, and held until closed: the dialog is gone, and what was filled in behind it is still there. Nothing was sent: this dialog never sends.
        showTimeoutNotice('verify', { action: request.label })
      }, timeoutMs)
    }
    const show = (next: VerifyView) => {
      view = next
      live.instance?.update(render())
      arm(next)
    }
    const end = (close: () => void, value: boolean) => {
      close()
      settle(value)
    }

    const refreshOffer = async (close: () => void) => {
      offer = await resolveStepUpOffer(authnBase)
      if (offer.ok) {
        show('needs')
        return
      }
      if (offer.reason === 'not-configured') {
        showStepUpNotice(noticeForNoOffer(offer))
        end(close, false)
        return
      }
      show('unreachable')
    }

    const afterWindow = (close: () => void, popup: PopupSession) => {
      void popup.done.then((outcome) => {
        session = null
        if (settled) { return }
        if (outcome.kind === 'verified') {
          stale = false
          secondRound = false
          show('verified')
          return
        }
        if (outcome.kind === 'closed') {
          show('closed')
          return
        }
        if (outcome.kind === 'unavailable') {
          showStepUpNotice({ kind: 'failed', text: t('app.auth.social-login.needs-secure-context'), title: t('app.stepup.prompt.title') })
          end(close, false)
          return
        }
        switch (outcome.reason) {
          case 'different-person':
            username = getUserInfo().username
            show('different')
            return
          case 'not-configured':
          case 'cannot-reach':
            showStepUpNotice({ kind: outcome.reason })
            end(close, false)
            return
          case 'blocked':
            // The account is blocked: said once, with no Verify again, whatever the method.
            showStepUpNotice({ kind: 'failed', text: t('app.auth.login-failure.account-blocked'), title: t('app.auth.login-failure.title.escalate') })
            end(close, false)
            return
          case 'session-ended':
            // The sign-in was ended: no Verify again. A signed-in page raises its sign-in surface (the transport's); a page
            // with none says so here, and nothing is cleared.
            if (onSessionEnded) { onSessionEnded() } else {
              showStepUpNotice({ kind: 'failed', text: t('app.auth.login-failure.session-ended'), title: t('app.auth.failure.session-ended.title') })
            }
            end(close, false)
            return
          case 'unreachable':
            show('unreachable')
            return
          case 'stale':
            stale = true
            show('refused')
            return
          case 'second-factor':
            secondRound = true
            show('second-factor')
            return
          case 'second-factor-refused':
            secondRound = false
            show('second-factor-refused')
            return
          default:
            show('refused')
        }
      })
    }

    handlers.ok = (close) => {
      if (view === 'verified') {
        end(close, true)
        return
      }
      if (view === 'waiting') {
        session?.focus()
        return
      }
      if (view === 'unreachable' || !offer.ok) {
        void refreshOffer(close)
        return
      }
      // THE CLICK: the window is opened here, before anything is awaited, or a popup blocker takes it.
      const popup = openVerifyPopup(offer, request.acr, authnBase, undefined, stale, secondRound)
      if (popup === null) {
        // The browser refused the window: the dialog says so and stays. The person allows pop-ups and tries again (this same button, a click
        // of their own), or chooses the full page. Nothing leaves by itself: what was entered behind the dialog is still there.
        show('blocked')
        return
      }
      session = popup
      show('waiting')
      afterWindow(close, popup)
    }
    // The full page: the redirect, which needs no window. The way back reopens the action where it can; where it cannot, the page says what happened.
    handlers.fullPage = () => {
      if (!offer.ok) { return }
      const ready = offer
      void (async () => {
        const started = await startStepUp(ready, {
          acr: request.acr,
          action: request.reopen,
          after: afterOf({ action: request.reopen, fromForm: request.fromForm }),
          redone: stale,
          returnTo,
          ...(secondRound ? { secondRound: true } : {}),
        })
        if (!started) { showStepUpNotice({ kind: 'failed', text: t('app.auth.social-login.needs-secure-context'), title: t('app.stepup.prompt.title') }) }
        live.instance?.destroy()
        settle(false)
      })()
    }
    handlers.cancel = () => {
      session?.cancel()
      settle(false)
    }

    live.instance = host.confirm(render())
    if (typed) {
      typed.refresh = () => { live.instance?.update(render()) }
    }
    arm(view)
  })
}
