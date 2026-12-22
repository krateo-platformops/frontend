/**
 * A rest action's `target`: the object it writes to, built from the row it was fired on.
 *
 * The ref the action names supplies the verb and payload; the target replaces its path with
 * `/call?resource=<plural>&apiVersion=<group/version>&name=<name>&namespace=<namespace>[&subresource=<sub>]`, every part filled
 * from the row. A part that has no plain value on the row (missing, empty, a list) makes the whole target
 * unbuildable: nothing is sent, because a write to a half-built target is a write to the wrong object.
 */
import { t } from '../i18n'
import type { ResourceRef, WidgetAction } from '../types/Widget'

import { fillRowText } from './confirmationRow'
import type { ActionContext } from './useHandleActions'

type RestAction = WidgetAction & { type: 'rest' }
type Target = NonNullable<RestAction['target']>

const PLACEHOLDER = /\$\{([^}]+)\}/g

/**
 * A subresource is ONE path segment of the apiserver's URL (`status`, `scale`): lowercase letters, digits and "-", starting and ending
 * with a letter or digit. No "/" (it would name another subresource), "?", "#" or "%" (they would smuggle a query or an encoding past
 * the confirm), the same guard as the names of a set op (applyResourceSet.ts).
 */
const SUBRESOURCE = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/

/** The target's path for this row, or null when any part cannot be filled. */
export const targetPath = (target: Target, row: unknown): string | null => {
  const fill = (text: string | undefined): string | null => {
    if (text === undefined) { return '' }
    const { missing, text: filled } = fillRowText(text, row, true)

    return missing ? null : filled.trim()
  }
  const [apiVersion, resource, name, namespace, subresource] = [fill(target.apiVersion), fill(target.resource), fill(target.name), fill(target.namespace), fill(target.subresource)]
  if (!apiVersion || !resource || !name || namespace === null) { return null }
  // Unset or empty: no subresource, and the path is what it always was. Set but not one clean segment: a half-built target, nothing is sent.
  if (subresource === null || (subresource !== '' && !SUBRESOURCE.test(subresource))) { return null }
  const parts = [`resource=${encodeURIComponent(resource)}`, `apiVersion=${encodeURIComponent(apiVersion)}`, `name=${encodeURIComponent(name)}`]
  if (namespace) { parts.push(`namespace=${encodeURIComponent(namespace)}`) }
  if (subresource) { parts.push(`subresource=${encodeURIComponent(subresource)}`) }

  return `/call?${parts.join('&')}`
}

/** The ref with its path replaced by the row's target; the ref itself when the action has none; null when the target cannot be built. */
export const withRowTarget = (action: WidgetAction, ref: ResourceRef, row: unknown): ResourceRef | null => {
  if (action.type !== 'rest' || !action.target) { return ref }
  const path = targetPath(action.target, row)

  return path === null ? null : { ...ref, path }
}

/** The row fields an action's target needs, for the row to decide whether the action is offered at all. */
export const targetFields = (action: WidgetAction | undefined): string[] => {
  if (action?.type !== 'rest' || !action.target) { return [] }

  return Object.values(action.target).flatMap((text) => [...String(text).matchAll(PLACEHOLDER)].map((match) => match[1].trim()))
}

/** Say that nothing was sent because the row does not name the object. */
export const refuseUnbuildableTarget = (ctx: Pick<ActionContext, 'notification' | 'setLoading'>): undefined => {
  ctx.setLoading(false)
  ctx.notification.error({ description: t('app.common.actions.target.unbuildable'), message: t('app.common.actions.error-title'), placement: 'bottomLeft' })
}

/**
 * The ref an action with a `target` and no `resourceRefId` writes through: no declared ref, so the target is the
 * whole destination (its verb, the action's own payload). Undefined when the action has no verb to write with.
 */
export const refOfTarget = (action: WidgetAction): ResourceRef | undefined => {
  if (action.type !== 'rest' || action.resourceRefId || !action.target?.verb) { return undefined }

  return { allowed: true, id: action.id, path: '', payload: action.payload ?? {}, verb: action.target.verb }
}
