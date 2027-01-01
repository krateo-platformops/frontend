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
import { secondsUntil } from '../utils/signInHold'

import { openVerifyPopup, type PopupSession } from './popupVerify'
import { credentialStatus } from './stepUpCredential'
import { noticeForNoOffer, resolveStepUpOffer, startStepUp, type StepUpOffer } from './stepUpFlow'
import { verifiedLineOf } from './stepUpGate'
import { showStepUpNotice } from './stepUpNotice'
import { afterOf, type PendingAction } from './stepUpPending'
import { showTimeoutNotice } from './timeoutNotice'
import { type VerifyView, verifyDialogProps } from './verifyDialogProps'

/** How often the dialog counts down the wait of a busy sign-in service. */
const COUNTDOWN_MS = 250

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
  /** Ops of a write set already written before the one that asks (not rolled back): the dialog says so in place of "nothing was changed", and offers no full page (leaving would drop the ops still missing). */
  applied?: number
  /** Called when the dialog ends because the verification isn't possible, with another window saying why; never for a person who cancels or doesn't answer. */
  onNotPossible?: () => void
  /** Asked right before the dialog opens, which can be long after it was asked for (hooks/confirmTurn.ts): is the person who is to verify still the one signed in? */
  samePerson?: () => boolean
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
  if (request.samePerson?.() === false) { return false }
  if (!offer.ok && offer.reason === 'not-configured') {
    request.onNotPossible?.()
    showStepUpNotice(noticeForNoOffer(offer))
    return false
  }

  return new Promise<boolean>((resolve) => {
    let settled = false
    // A dialog that waited for its turn (hooks/confirmTurn.ts) can find the level verified meanwhile: it starts at the confirm step.
    const alreadyHeld = credentialStatus(request.acr, getUserInfo().username).state === 'valid'
    const unverified: VerifyView = offer.ok ? 'needs' : 'unreachable'
    let view: VerifyView = alreadyHeld ? 'verified' : unverified
    let session: PopupSession | null = null
    // The sign-in service was busy: its sentence, and when a new window may be opened. The dialog stays, and with it the action.
    let busy: { retryAt?: number; text: string } | undefined
    const live: { countdown?: ReturnType<typeof setInterval>; timer?: ReturnType<typeof setTimeout>; instance?: ReturnType<ConfirmHost['confirm']> } = {}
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
      return verifyDialogProps(view, base(verified), { applied: request.applied, busy: busy && { seconds: secondsUntil(busy.retryAt), text: busy.text }, expiredAt: request.expiredAt, fromForm: request.fromForm, label: request.label, locale: getLocale(), username }, {
        onCancel: () => { handlers.cancel() },
        ...(request.applied ? {} : { onFullPage: () => { handlers.fullPage() } }),
        onOk: (close) => { handlers.ok(close) },
      })
    }
    const settle = (value: boolean) => {
      if (settled) { return }
      settled = true
      clearTimeout(live.timer)
      clearInterval(live.countdown)
      resolve(value)
    }
    // Deny on silence, like every other confirm: an unanswered dialog does not hold the next action hostage. The five minutes run from the
    // person's LAST step, not from the dialog's opening: every view the dialog shows starts them again, and they do not run while the verification
    // window is open (the person is typing the code there; closing the window shows 'closed', which starts them again). A wait the person cannot
    // shorten (`busy`) comes on top.
    const arm = (next: VerifyView) => {
      clearTimeout(live.timer)
      if (next === 'waiting') { return }
      live.timer = setTimeout(() => {
        if (settled) { return }
        session?.cancel()
        live.instance?.destroy()
        settle(false)
        // Said, and held until closed: the dialog is gone, and what was filled in behind it is still there. Nothing was sent: this dialog never sends.
        showTimeoutNotice('verify', { action: request.label, ...(request.applied ? { applied: request.applied } : {}) })
      }, timeoutMs + (next === 'busy' ? secondsUntil(busy?.retryAt) * 1000 : 0))
    }
    const show = (next: VerifyView) => {
      view = next
      live.instance?.update(render())
      arm(next)
      clearInterval(live.countdown)
      if (next === 'busy' && secondsUntil(busy?.retryAt) > 0) {
        live.countdown = setInterval(() => {
          live.instance?.update(render())
          if (secondsUntil(busy?.retryAt) === 0) { clearInterval(live.countdown) }
        }, COUNTDOWN_MS)
      }
    }
    const end = (close: () => void, value: boolean) => {
      close()
      settle(value)
    }

    /** Another window says why the verification isn't possible. */
    const endNotPossible = (close: () => void) => {
      request.onNotPossible?.()
      end(close, false)
    }

    const refreshOffer = async (close: () => void) => {
      offer = await resolveStepUpOffer(authnBase)
      if (offer.ok) {
        show('needs')
        return
      }
      if (offer.reason === 'not-configured') {
        showStepUpNotice(noticeForNoOffer(offer))
        endNotPossible(close)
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
          endNotPossible(close)
          return
        }
        switch (outcome.reason) {
          case 'different-person':
            username = getUserInfo().username
            show('different')
            return
          case 'not-configured':
          case 'cannot-reach':
            showStepUpNotice(outcome.reason === 'cannot-reach' && request.applied
              ? { kind: 'failed', text: t('app.stepup.cannot-reach.partial', { applied: request.applied }), title: t('app.stepup.cannot-reach.title') }
              : { kind: outcome.reason })
            endNotPossible(close)
            return
          case 'blocked':
            // The account is blocked: said once, with no Verify again, whatever the method.
            showStepUpNotice({ kind: 'failed', text: t('app.auth.login-failure.account-blocked'), title: t('app.auth.login-failure.title.escalate') })
            endNotPossible(close)
            return
          case 'session-ended':
            // The sign-in was ended: no Verify again. A signed-in page raises its sign-in surface (the transport's); a page
            // with none says so here, and nothing is cleared.
            if (onSessionEnded) { onSessionEnded() } else {
              showStepUpNotice({ kind: 'failed', text: t('app.auth.login-failure.session-ended'), title: t('app.auth.failure.session-ended.title') })
            }
            endNotPossible(close)
            return
          case 'busy':
            // The next window keeps what this one was (`stale`, `secondRound`): the service decided nothing about it.
            busy = outcome.busy
            show('busy')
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
      if (view === 'busy' && secondsUntil(busy?.retryAt) > 0) { return }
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
