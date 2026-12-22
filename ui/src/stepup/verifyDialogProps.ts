/**
 * The props of the action dialog at each step of an in-dialog verification, as pure data (the pattern of
 * hooks/confirmModalProps.ts, whose props it starts from). The title and the body of the action stay what they
 * were; only the line above them, the buttons and, for a dead end, the whole text change.
 */
import { Alert, Typography } from 'antd'
import type { ModalFuncProps } from 'antd/es/modal/interface'
import { createElement, Fragment } from 'react'

import { dismissButtonProps } from '../components/DismissButton'
import { t } from '../i18n'

import { clockTime } from './stepUpCredential'
import { defaultActionLabel } from './stepUpPrompt'

export type VerifyView =
  /** The action needs a verification and none is held (or the one held ran out: `expiredAt`). */
  | 'needs'
  /** The popup is open; the dialog waits for it. */
  | 'waiting'
  /** Verified: back on the confirm step, one click on the action's own button sends. */
  | 'verified'
  /** The popup was closed before it finished. */
  | 'closed'
  /** The sign-in service returned a code that was not accepted. */
  | 'refused'
  /** The second factor is still to be confirmed: one more round, from the button. */
  | 'second-factor'
  /** The second round was refused too: the service did not report a second factor. The button starts again. */
  | 'second-factor-refused'
  /** The verified account is not the one signed in here. */
  | 'different'
  /** The sign-in service could not be reached. */
  | 'unreachable'

export interface VerifyCopyContext {
  /** What the action is called in the sentence; the list entry's label. */
  label?: string
  /** When an earlier verification ran out. */
  expiredAt?: number
  locale?: string
  /** The signed-in account, named when another one was verified. */
  username?: string
}

export interface VerifyHandlers {
  /** Takes antd's `close`: it is called, or not, by the handler itself (a button that keeps the dialog open does not call it). */
  onOk: (close: () => void) => void
  onCancel: () => void
}

/** Which button label each view puts where the action's own (Approve) normally is. */
const OK_KEY: Partial<Record<VerifyView, Parameters<typeof t>[0]>> = {
  closed: 'app.stepup.dialog.verify-again',
  different: 'app.stepup.dialog.verify-again',
  refused: 'app.stepup.dialog.verify-again',
  'second-factor': 'app.stepup.second-factor.continue',
  'second-factor-refused': 'app.stepup.dialog.verify-again',
  unreachable: 'app.stepup.dialog.try-again',
  waiting: 'app.stepup.dialog.bring-back',
}

const TEXT = (view: VerifyView, ctx: VerifyCopyContext): { title?: string; text?: string } => {
  switch (view) {
    case 'closed':
      return { text: t('app.stepup.dialog.closed.text'), title: t('app.stepup.dialog.closed.title') }
    case 'refused':
      return { text: t('app.stepup.dialog.refused.text'), title: t('app.stepup.dialog.refused.title') }
    case 'second-factor':
      return { text: t('app.stepup.second-factor.text'), title: t('app.stepup.second-factor.title') }
    case 'second-factor-refused':
      return { text: t('app.stepup.second-factor.refused-text'), title: t('app.stepup.second-factor.refused-title') }
    case 'different':
      return { text: t('app.stepup.dialog.different.text', { username: ctx.username ?? '' }), title: t('app.stepup.dialog.different.title') }
    case 'unreachable':
      return { text: t('app.stepup.dialog.unreachable.text'), title: t('app.stepup.dialog.unreachable.title') }
    case 'waiting':
      return { text: t('app.stepup.dialog.waiting') }
    default:
      return {}
  }
}

/**
 * `base` is the action's own confirm props at the current step (with the Verified line once verified).
 * The result keeps its zIndex, width and danger styling, and swaps the rest per view.
 */
export const verifyDialogProps = (view: VerifyView, base: ModalFuncProps, ctx: VerifyCopyContext, handlers: VerifyHandlers): ModalFuncProps => {
  const common: ModalFuncProps = {
    cancelButtonProps: dismissButtonProps,
    cancelText: t('app.common.action.cancel'),
    onCancel: handlers.onCancel,
    zIndex: base.zIndex,
  }
  if (view === 'verified') { return { ...base, ...common, onOk: handlers.onOk } }

  const { text, title } = TEXT(view, ctx)
  if (view === 'needs') {
    const action = ctx.label && ctx.label !== '' ? ctx.label : defaultActionLabel()
    const line = ctx.expiredAt === undefined
      ? t('app.stepup.dialog.needs', { action })
      : t('app.stepup.dialog.needs-expired', { time: clockTime(ctx.expiredAt, ctx.locale) })
    return {
      ...base,
      ...common,
      content: createElement(Fragment, null, createElement('div', { 'data-testid': 'step-up-needs' }, createElement(Alert, { message: line, showIcon: true, style: { marginBottom: 12 }, type: 'info' })), base.content),
      okText: t('app.stepup.dialog.verify'),
      onOk: handlers.onOk,
    }
  }
  return {
    ...common,
    // The action's own title stays while the popup is open; every other step names itself.
    content: createElement('div', { 'data-testid': `step-up-${view}` }, createElement(Typography.Paragraph, null, text)),
    okText: t(OK_KEY[view] ?? 'app.stepup.dialog.verify-again'),
    onOk: handlers.onOk,
    title: title ?? base.title,
  }
}
