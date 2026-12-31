/**
 * The three actions that open or go somewhere rather than write: `navigate`, `openDrawer`, `openModal`.
 * Split out of useHandleActions.ts (max-lines); the dispatcher imports them.
 */
import { t } from '../i18n'
import type { ResourceRef, WidgetAction } from '../types/Widget'
import { displayText } from '../utils/jq-expression'
import { isExternalUrl, isInAppRoute } from '../utils/navigation'
import { appHistorySteps } from '../widgets/Form/cancelNavigation'
import { keyedFields } from '../widgets/List/itemTemplate'

import { withQueryKeys } from './actionQueryKeys'
import { interpolateRedirectUrl } from './actionUrls'
import { fillRowText } from './confirmationRow'
import type { ActionContext, ActionRuntime } from './useHandleActions'

export { runCopy } from './actionCopy'
export { runDismiss } from './actionDismiss'

/** One sentence and no navigation: the destination a row names is missing or is not one the app follows. */
const refuseRowDestination = (ctx: ActionContext, description: string): void => {
  ctx.setLoading(false)
  ctx.message.destroy()
  ctx.notification.error({ description, message: t('app.common.actions.error-title') })
}

/**
 * `pathValueKey`: the destination is the whole value of one field of the row the action was fired from (an external
 * change-request URL, a route the server built). Only an http(s) URL or an in-app route is followed, so a value from
 * the data can never be `javascript:` or `data:`; anything else, an empty value, or no row, goes nowhere.
 */
const runNavigateToRowValue = async (key: string, action: WidgetAction & { type: 'navigate' }, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  const value = runtime.customPayload?.[key]
  const destination = typeof value === 'string' ? value.trim() : ''
  if (!destination) { return refuseRowDestination(ctx, t('app.common.actions.navigate.row-value-missing')) }
  if (!isExternalUrl(destination) && !isInAppRoute(destination)) { return refuseRowDestination(ctx, t('app.common.actions.navigate.row-value-refused')) }
  if (!action.requireConfirmation || await ctx.confirm()) { await ctx.navigate(destination) }
}

/** An address that could not be worked out (`/jq` gave no answer): nothing is navigated to, and the person is told. */
export const refuseJqNavigate = (ctx: ActionContext): void => {
  ctx.message.destroy()
  ctx.notification.error({ description: t('app.common.actions.jq-failed.navigate'), message: t('app.common.actions.jq-failed.navigate-title') })
}

/**
 * The request was answered, but the page it was meant to lead to could not be worked out (`/jq` gave no answer).
 * Not an error and not "nothing was sent": what the person sent was received, so they are told to open the page themselves.
 */
export const warnNextPageUnavailable = (ctx: ActionContext, wrote = true): void => {
  ctx.message.destroy()
  // A read saved nothing: it does not say "Saved".
  ctx.notification.warning(wrote
    ? { description: t('app.common.actions.jq-failed.next-description'), message: t('app.common.actions.jq-failed.next-title') }
    : { description: t('app.common.actions.jq-failed.read-description'), message: t('app.common.actions.jq-failed.read-title') })
}

export const runNavigate = async (action: WidgetAction & { type: 'navigate' }, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  if (action.pathValueKey) { return runNavigateToRowValue(action.pathValueKey, action, runtime, ctx) }
  if (!action.path) {
    // Navigation must target a real route via `path`. The legacy resourceRefId →
    // `?widgetEndpoint=` content-swap bypass is removed.
    ctx.message.destroy()
    ctx.notification.error({
      description: t('app.common.actions.navigate.no-path'),
      message: t('app.common.actions.error-title'),
    })

    return
  }

  // Back to where the person came from, when that was a page of this app (the same rule as a form's Cancel, cancelNavigation.ts).
  if (action.back && ctx.goBack && appHistorySteps() > 0) {
    if (!action.requireConfirmation || await ctx.confirm()) { ctx.goBack() }

    return
  }

  // A full `${…}` jq path resolves against the widget; otherwise, for a per-row action
  // (List rowAction) the row rides in as customPayload — interpolate `${field}` placeholders
  // from it (e.g. /marketplace/${name}/install), so one action serves every row. Static
  // paths (no placeholders / no customPayload) pass through unchanged.
  let updatedUrl = action.path
  if (action.path.startsWith('${')) {
    const { path } = action
    const resolved = await displayText(() => ctx.resolveJq(path, { widget: runtime.widget }), undefined)
    // An address that could not be worked out is not navigated to: the person is told, nothing happens.
    if (resolved === undefined) { return refuseJqNavigate(ctx) }
    updatedUrl = resolved
  } else if (runtime.customPayload) {
    updatedUrl = interpolateRedirectUrl(runtime.customPayload, action.path) ?? action.path
  }

  updatedUrl = withQueryKeys(updatedUrl, action.queryKeys, action.queryMessageValues)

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

/**
 * The title of a drawer or dialog opened from a row, with the row's values in it: `${field}` placeholders (the same as a
 * confirmation's) filled from the row the action was fired for. Written once for every row, a title such as "Delete secrets
 * · ${name}" names the row that was clicked. A placeholder the row has no value for is left out together with the
 * separator that led to it, so the title reads without it and never shows an empty or raw placeholder.
 */
export const titleFromRow = (title: string | undefined, row: unknown): string | undefined => {
  if (!title || !title.includes('${')) { return title }
  const { missing, text } = fillRowText(title, row)
  if (!missing) { return text }
  // Only the missing placeholders go: fill each one on its own, and tidy what is left around the gap.
  const kept = title.replace(/\s*[·|:,–—-]?\s*\$\{([^}]+)\}/g, (whole, path: string) => (fillRowText(`\${${path}}`, row).missing ? '' : whole))
  return fillRowText(kept, row).text.replace(/^[\s·|:,–—-]+|[\s·|:,–—-]+$/g, '').replace(/\s{2,}/g, ' ')
}

/** Most values a widget may hand the one it opens, and the longest of them (the same bounds a write's `setExtras` keeps). */
const MAX_EXTRAS_VALUES = 16
const MAX_EXTRAS_VALUE_LENGTH = 512

/**
 * The extras whose values the SERVER wrote (`extrasValues`): taken as the text they are, no row involved, so a Button or a
 * Card can open a form for the object it shows. A value that is not a non-empty string is left out; at most 16 are kept,
 * each cut at 512 characters. Undefined when none is left, so the widget opens exactly as it always did.
 */
export const writtenExtras = (values: Readonly<Record<string, unknown>> | undefined): Record<string, string> | undefined => {
  if (!values) { return undefined }
  const kept = Object.entries(values)
    .flatMap(([key, value]) => (typeof value === 'string' && value !== '' ? [[key, value.slice(0, MAX_EXTRAS_VALUE_LENGTH)] as const] : []))
    .slice(0, MAX_EXTRAS_VALUES)
  return kept.length > 0 ? Object.fromEntries(kept) : undefined
}

/** What an opened drawer or modal is handed: the row's fields, then the server-written values over them. */
const openedExtras = (action: { extras?: Readonly<Record<string, string>>; extrasValues?: Readonly<Record<string, unknown>> }, row: Record<string, unknown> | undefined): Record<string, unknown> | undefined => {
  const merged = { ...rowExtras(action.extras, row), ...writtenExtras(action.extrasValues) }
  return Object.keys(merged).length > 0 ? merged : undefined
}

/**
 * A drawer's title in the row's own words: `titleKeyField` names the row field holding the catalog key, `titleParamsField` the one holding its ICU values
 * (an object or the JSON text of one), as a Listy item's `primaryTextKeyField` / `primaryTextParamsField` do. Where the row has no such field, or the catalog
 * has no entry for the key, the `title` counts as it always did.
 */
const drawerTitle = (action: { title?: string; titleKeyField?: string; titleParamsField?: string }, row: unknown): string | undefined => {
  const written = titleFromRow(action.title, row)
  return keyedFields(action.titleKeyField, action.titleParamsField, row, written ?? '') || written
}

/**
 * `requireConfirmation` asks before the drawer or the dialog opens, as it does before `navigate` goes (frontend#1536): it was read
 * only for `navigate`, so on these two it changed nothing. Declined, nothing opens.
 */
export const runOpenDrawer = async (action: WidgetAction & { type: 'openDrawer' }, resourceRef: ResourceRef, ctx: ActionContext, runtime?: ActionRuntime): Promise<void> => {
  ctx.setLoading(false)
  if (action.requireConfirmation && !(await ctx.confirm())) { return }
  const extras = openedExtras(action, runtime?.customPayload)
  ctx.openDrawer({ size: action.size, title: drawerTitle(action, runtime?.customPayload), widgetEndpoint: resourceRef.path, ...(extras ? { extras } : {}) })
}

export const runOpenModal = async (action: WidgetAction & { type: 'openModal' }, resourceRef: ResourceRef, ctx: ActionContext, runtime?: ActionRuntime): Promise<void> => {
  ctx.setLoading(false)
  if (action.requireConfirmation && !(await ctx.confirm())) { return }
  const extras = openedExtras(action, runtime?.customPayload)
  ctx.openModal({ customWidth: action.customWidth, size: action.size, title: titleFromRow(action.title, runtime?.customPayload), widgetEndpoint: resourceRef.path, ...(extras ? { extras } : {}) })
}

export const refuseMissingRef = (action: WidgetAction, runtime: ActionRuntime, ctx: ActionContext): void => {
  ctx.message.destroy()
  // X2 — a denial is not a defect. The ref may be absent because the author never declared it
  // (a real authoring error, and the author's to fix) or because RBAC removed it for THIS viewer
  // (nothing is wrong, and nothing the viewer can fix). Reporting the second as the first blames
  // the author for the viewer's permissions and sends people hunting a typo that is not there.
  //
  // Deliberately says only that the action is not permitted, never which resource was withheld:
  // naming it would leak the existence of something outside the viewer's scope, which is the
  // same reason a denied child renders as absence rather than as an announcement. It does name the
  // ACTION (the widget's own action id, which the viewer's page already carries), so "which button"
  // is answerable without saying which ref or namespace was withheld.
  const refId = 'resourceRefId' in action ? action.resourceRefId : undefined
  const denied = !!refId && !!runtime.deniedRefIds?.includes(refId)
  ctx.notification[denied ? 'warning' : 'error']({
    description: denied
      ? t('app.common.actions.denied.description', { action: action.id })
      : t('app.common.actions.missing-ref', { id: refId ?? '' }),
    message: denied ? t('app.common.actions.denied.title') : t('app.common.actions.error-title'),
  })
  // The spinner was raised above and nothing downstream will clear it: a missing or denied ref
  // returns here, before the try/finally that owns setLoading(false).
  ctx.setLoading(false)
}
