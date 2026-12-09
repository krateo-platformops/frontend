/**
 * The three actions that open or go somewhere rather than write: `navigate`, `openDrawer`, `openModal`.
 * Split out of useHandleActions.ts (max-lines); the dispatcher imports them.
 */
import { t } from '../i18n'
import type { ResourceRef, WidgetAction } from '../types/Widget'
import { jqText } from '../utils/jq-expression'

import { interpolateRedirectUrl } from './actionUrls'
import type { ActionContext, ActionRuntime } from './useHandleActions'

export const runNavigate = async (action: WidgetAction & { type: 'navigate' }, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  if (!action.path) {
    // Navigation must target a real route via `path`. The legacy resourceRefId →
    // `?widgetEndpoint=` content-swap bypass is removed.
    ctx.message.destroy()
    ctx.notification.error({
      description: t('app.common.actions.navigate.no-path'),
      message: t('app.common.actions.error-title'),
      placement: 'bottomLeft',
    })

    return
  }

  // A full `${…}` jq path resolves against the widget; otherwise, for a per-row action
  // (List rowAction) the row rides in as customPayload — interpolate `${field}` placeholders
  // from it (e.g. /marketplace/${name}/install), so one action serves every row. Static
  // paths (no placeholders / no customPayload) pass through unchanged.
  let updatedUrl = action.path
  if (action.path.startsWith('${')) {
    updatedUrl = jqText(await ctx.resolveJq(action.path, { widget: runtime.widget }))
  } else if (runtime.customPayload) {
    updatedUrl = interpolateRedirectUrl(runtime.customPayload, action.path) ?? action.path
  }

  if (!action.requireConfirmation || await ctx.confirm()) {
    await ctx.navigate(updatedUrl)
  }
}

export const runOpenDrawer = (action: WidgetAction & { type: 'openDrawer' }, resourceRef: ResourceRef, ctx: ActionContext): void => {
  ctx.setLoading(false)
  ctx.openDrawer({ size: action.size, title: action.title, widgetEndpoint: resourceRef.path })
}

export const runOpenModal = (action: WidgetAction & { type: 'openModal' }, resourceRef: ResourceRef, ctx: ActionContext): void => {
  ctx.setLoading(false)
  ctx.openModal({ customWidth: action.customWidth, size: action.size, title: action.title, widgetEndpoint: resourceRef.path })
}
