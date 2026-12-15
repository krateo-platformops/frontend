/**
 * The `copy` action: put a value the page holds on the clipboard, and say so. Nothing is sent to the server.
 *
 * `text` is data (a widgetDataTemplate fills it like any widgetData field); on a row action it may carry
 * `${field}` placeholders, filled from the row the action was fired on. A placeholder with no plain value
 * copies nothing and says so: a half-filled manifest on the clipboard is worse than none.
 */
import { t } from '../i18n'
import type { WidgetAction } from '../types/Widget'

import { fillRowText } from './confirmationRow'
import type { ActionContext, ActionRuntime } from './useHandleActions'

/**
 * Write `text` to the clipboard. The async API needs a secure context (https or localhost); a portal served
 * over plain http (an internal load balancer) has none, so it falls back to selecting a hidden field and
 * `execCommand('copy')`. Resolves false when neither worked.
 */
export const writeClipboard = async (text: string): Promise<boolean> => {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text)

      return true
    } catch {
      // Permission refused or the document is not focused: try the older way.
    }
  }
  if (typeof document === 'undefined') { return false }
  const field = document.createElement('textarea')
  field.value = text
  field.setAttribute('readonly', '')
  field.style.position = 'fixed'
  field.style.opacity = '0'
  document.body.append(field)
  field.select()
  try {
    return document.execCommand('copy')
  } catch {
    return false
  } finally {
    field.remove()
  }
}

export const runCopy = async (action: WidgetAction & { type: 'copy' }, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  const { missing, text } = fillRowText(action.text, runtime.customPayload ?? {}, true)
  ctx.message.destroy()
  if (missing || text === '') {
    ctx.notification.error({ description: t('app.common.actions.copy.empty'), message: t('app.common.actions.copy.failed-title'), placement: 'bottomLeft' })

    return
  }
  if (await writeClipboard(text)) {
    ctx.notification.success({ description: action.successMessage ?? t('app.common.actions.copy.done'), message: t('app.common.actions.copy.done-title'), placement: 'bottomLeft' })

    return
  }
  ctx.notification.error({ description: t('app.common.actions.copy.blocked'), message: t('app.common.actions.copy.failed-title'), placement: 'bottomLeft' })
}
