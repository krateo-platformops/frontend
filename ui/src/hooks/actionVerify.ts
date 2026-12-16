import { t } from '../i18n'
import { displayText } from '../utils/jq-expression'

import type { ActionContext } from './useHandleActions'

/**
 * `verify` on a rest action: did the write take effect?
 *
 * A server can answer 2xx and still have ignored part of the request (a CRD that prunes a field it
 * does not know, an admission webhook that drops one). `verify` is ONE `${…}` jq expression over the same
 * input as `successMessage` (`.response` is what the server answered, `.json` the body sent). The
 * write took effect only when it evaluates to exactly `true`. Anything else, an expression that does not
 * evaluate, or text that is not an expression, is a failed check: a check that quietly passed would be the
 * very silence `verify` exists to end.
 */
export const verifyPassed = async (verify: string, render: (expression: string) => Promise<unknown>): Promise<boolean> => {
  if (!verify.trim().startsWith('${')) { return false }
  try {
    return (await render(verify)) === true
  } catch (error) {
    console.error('[action] the verify expression could not be evaluated, so the write counts as not verified:', error)
    return false
  }
}

/** `verify` checks ONE write's response: a set (`ops`, `fanOutPath`) has N, and an awaited event has none. */
const unsupportedWith = (action: { fanOutPath?: string; ops?: unknown; onEventNavigateTo?: unknown; verify?: unknown }): boolean =>
  action.verify !== undefined && (action.ops !== undefined || !!action.fanOutPath || action.onEventNavigateTo !== undefined)

/** Refuses, before anything is sent, a `verify` on a shape that cannot be checked. True when it did. */
export const refuseUnsupportedVerify = (action: Parameters<typeof unsupportedWith>[0], ctx: ActionContext): boolean => {
  if (!unsupportedWith(action)) { return false }
  ctx.message.destroy()
  ctx.notification.error({ description: t('app.common.actions.verify-unsupported'), message: t('app.common.actions.warning-title'), placement: 'bottomLeft' })
  ctx.setLoading(false)
  return true
}

/**
 * After a 2xx: when `verify` is set and not satisfied, warns in place of the success toast and returns true.
 * The warning is the action's `verifyFailedMessage` (a `${…}` jq expression is resolved with `render`); unset, the generic text.
 */
export const warnIfNotVerified = async (
  action: { verify?: string; verifyFailedMessage?: string },
  ctx: ActionContext,
  held: { span?: { failed: (reason: string) => void } },
  render: (expression: string) => Promise<unknown>,
): Promise<boolean> => {
  if (action.verify === undefined || await verifyPassed(action.verify, render)) { return false }
  const { verifyFailedMessage: custom } = action
  const generic = t('app.common.actions.verify-failed')
  let description = generic
  if (custom) { description = custom.startsWith('${') ? await displayText(() => render(custom), generic) : custom }
  ctx.message.destroy()
  ctx.notification.warning({ description, message: t('app.common.actions.warning-title'), placement: 'bottomLeft' })
  held.span?.failed('the write was accepted but did not take effect')
  return true
}
