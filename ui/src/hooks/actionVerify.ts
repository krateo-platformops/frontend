import { isEqual } from 'lodash'

import { t } from '../i18n'

import type { ActionContext } from './useHandleActions'

/**
 * `verify` on a rest action: did the write take effect?
 *
 * A server can answer 2xx and still have ignored part of the request (a CRD that prunes a field it
 * does not know, an admission webhook that drops one). The response carries the object as stored, so
 * the check reads the field the write was meant to set from THAT, and compares it.
 *
 * Exactly one of `equals` and `notEquals` is set. With both, or neither, there is nothing sound to
 * compare, and a check that silently passed would be the very silence `verify` exists to end: it
 * reports `invalid`, which the caller treats as a failed check.
 */
export type ActionVerify = { equals?: unknown; notEquals?: unknown; path: string }

export type VerifyOutcome = 'failed' | 'invalid' | 'ok'

/** The value at a dot path (a number segment picks an array element), and whether there is one. */
const valueAt = (body: unknown, path: string): { found: boolean; value?: unknown } => {
  let node: unknown = body
  for (const key of path.split('.')) {
    if (typeof node !== 'object' || node === null || !Object.hasOwn(node, key)) { return { found: false } }
    node = (node as Record<string, unknown>)[key]
  }
  return { found: true, value: node }
}

export const verifyOutcome = (verify: ActionVerify, body: unknown): VerifyOutcome => {
  const hasEquals = Object.hasOwn(verify, 'equals')
  const hasNotEquals = Object.hasOwn(verify, 'notEquals')
  if (hasEquals === hasNotEquals || verify.path === '') { return 'invalid' }
  const { found, value } = valueAt(body, verify.path)
  if (hasEquals) { return found && isEqual(value, verify.equals) ? 'ok' : 'failed' }
  return !found || !isEqual(value, verify.notEquals) ? 'ok' : 'failed'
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
  action: { verify?: ActionVerify; verifyFailedMessage?: string },
  body: unknown,
  ctx: ActionContext,
  held: { span?: { failed: (reason: string) => void } },
  render: (expression: string) => Promise<string>,
): Promise<boolean> => {
  if (action.verify === undefined || verifyOutcome(action.verify, body) === 'ok') { return false }
  const { verifyFailedMessage: custom } = action
  let description = t('app.common.actions.verify-failed')
  if (custom) { description = custom.startsWith('${') ? await render(custom) : custom }
  ctx.message.destroy()
  ctx.notification.warning({ description, message: t('app.common.actions.warning-title'), placement: 'bottomLeft' })
  held.span?.failed('the write was accepted but did not take effect')
  return true
}
