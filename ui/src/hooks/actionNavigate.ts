/**
 * The three actions that open or go somewhere rather than write: `navigate`, `openDrawer`, `openModal`.
 * Split out of useHandleActions.ts (max-lines); the dispatcher imports them.
 */
import { t } from '../i18n'
import type { ResourceRef, WidgetAction } from '../types/Widget'
import { jqText } from '../utils/jq-expression'
import { refEndpoint } from '../utils/refExtras'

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

/**
 * The request extras an `openDrawer` / `openModal` action hands the widget it opens: for each `extras`
 * entry `{ <extras key>: <row field> }`, the value the row it was fired for holds in that field. Only the
 * fields named are taken, never the whole row. Undefined when the action declares no `extras`, was fired
 * from no row, or the row holds none of the named fields, so the widget opens exactly as it always did.
 */
export const rowExtras = (mapping: Readonly<Record<string, string>> | undefined, row: Record<string, unknown> | undefined): Record<string, unknown> | undefined => {
  if (!mapping || !row) { return undefined }
  const picked = Object.fromEntries(Object.entries(mapping).flatMap(([key, field]) => (row[field] === undefined ? [] : [[key, row[field]]])))
  return Object.keys(picked).length > 0 ? picked : undefined
}

export const runOpenDrawer = (action: WidgetAction & { type: 'openDrawer' }, resourceRef: ResourceRef, ctx: ActionContext, runtime?: ActionRuntime): void => {
  ctx.setLoading(false)
  const extras = rowExtras(action.extras, runtime?.customPayload)
  ctx.openDrawer({ size: action.size, title: action.title, widgetEndpoint: refEndpoint(resourceRef), ...(extras ? { extras } : {}) })
}

export const runOpenModal = (action: WidgetAction & { type: 'openModal' }, resourceRef: ResourceRef, ctx: ActionContext, runtime?: ActionRuntime): void => {
  ctx.setLoading(false)
  const extras = rowExtras(action.extras, runtime?.customPayload)
  ctx.openModal({ customWidth: action.customWidth, size: action.size, title: action.title, widgetEndpoint: refEndpoint(resourceRef), ...(extras ? { extras } : {}) })
}
