import { t } from '../i18n'
import { JqEvaluationError } from '../utils/jq-expression'
import { SecretExpressionError } from '../utils/secretJq'
import { sessionEndedOf } from '../utils/sessionEndedError'

import { isTransportError, networkFailure, unsentFailure } from './actionFailure'
import type { ActionRuntime } from './actionRuntime'
import { MissingValueError } from './missingValue'
import { signInOnRefusal } from './signInOnRefusal'
import type { ActionContext } from './useHandleActions'

/** A write refused before anything was confirmed or sent: a form says so in itself, and stays. */
export const isUnsentRefusal = (error: unknown): error is Error => error instanceof SecretExpressionError || error instanceof MissingValueError

/**
 * What the dispatcher says of a throw that nothing handled while an action was being prepared or sent. The first two are
 * definition or availability problems, said as such, and both happen BEFORE anything is confirmed or sent:
 *  - a secret-bearing override that cannot be evaluated without sending the secret to `/jq` (refused);
 *  - `/jq` giving no answer for a value of the body (a network error, a non-2xx, an unreadable body): the values could not
 *    be prepared, nothing was sent, what the person typed is still there, and they can try again.
 * Anything else is the generic unhandled notice.
 */
export const thrownNotice = (error: unknown): { description: string; message: string } => {
  if (error instanceof SecretExpressionError) { return { description: error.message, message: t('app.common.actions.secret-refused') } }
  if (error instanceof MissingValueError) { return { description: error.message, message: t('app.common.actions.jq-failed.title') } }
  if (error instanceof JqEvaluationError) { return { description: t('app.common.actions.jq-failed.description'), message: t('app.common.actions.jq-failed.title') } }
  return { description: t('app.common.actions.unhandled', { reason: error instanceof Error ? error.message : String(error) }), message: t('app.common.actions.error-title') }
}

/** A throw nothing handled, said once: in the form that asked where it can be, else as a notice. */
export const tellThrown = (error: unknown, ctx: Pick<ActionContext, 'message' | 'notification' | 'onUnauthorized' | 'setLoading'>, onFailed?: ActionRuntime['onFailed']): void => {
  // Before the write: what the action needed was answered 401. Nothing was sent.
  const ended = sessionEndedOf(error)
  if (ended && signInOnRefusal(ctx, 401, ended.body, onFailed)) { return }
  // A request that got no answer, from a Form submit, is shown inline; anything else thrown here keeps its toast.
  if (isTransportError(error) && onFailed?.(networkFailure(error, (text) => text))) { return }
  // A write refused before anything was sent (a secret field it would have needed on the server, or no name for its object): a Form says so in the form, and it stays there.
  if (isUnsentRefusal(error) && onFailed?.(unsentFailure(error))) { return }
  ctx.notification.error({ ...thrownNotice(error) })
}
