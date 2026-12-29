import { t } from '../i18n'

import type { ActionContext, ActionRuntime } from './useHandleActions'

/** Say that nothing was saved: in the form that asked, else as a warning. The person presses again after signing in; nothing is repeated here. */
export const sayNotSaved = (ctx: Pick<ActionContext, 'notification'>, onFailed?: ActionRuntime['onFailed']): void => {
  if (onFailed?.({ kind: 'signed-out', message: 'the session had ended' })) { return }
  ctx.notification.warning({ description: t('app.common.actions.session-ended'), message: t('app.auth.session-ended.title') })
}

/**
 * A write (or a request an action needs before it) answered 401: the sign-in window opens, as for a read. False when the answer is
 * not 401 or nobody is signed in, and the caller goes on as before. A step-up answer is asked about first (actionStepUp.ts).
 */
export const signInOnRefusal = (
  ctx: Pick<ActionContext, 'message' | 'notification' | 'onUnauthorized' | 'setLoading'>,
  status: number,
  body: unknown,
  onFailed?: ActionRuntime['onFailed'],
): boolean => {
  if (status !== 401 || !ctx.onUnauthorized) { return false }
  ctx.message.destroy()
  ctx.setLoading(false)
  sayNotSaved(ctx, onFailed)
  ctx.onUnauthorized(body)
  return true
}
