import { t } from '../i18n'
import { JqEvaluationError } from '../utils/jq-expression'
import { SecretExpressionError } from '../utils/secretJq'

import { MissingValueError } from './missingValue'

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
