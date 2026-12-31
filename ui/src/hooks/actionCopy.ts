/**
 * The `copy` action: put a value the page holds on the clipboard, and say so. Nothing is sent to the server.
 *
 * `text` is data (a widgetDataTemplate fills it like any widgetData field); on a row action it may carry
 * `${field}` placeholders, filled from the row the action was fired on. A placeholder with no plain value
 * copies nothing and says so: a half-filled manifest on the clipboard is worse than none. `{portalAddress}` is the address
 * the portal is open at, so a page can offer the full address of one of its own pages.
 */
import { t } from '../i18n'
import type { WidgetAction } from '../types/Widget'
import { withPortalAddress } from '../utils/localTokens'
import { writeClipboard } from '../utils/writeClipboard'

import { fillRowText } from './confirmationRow'
import type { ActionContext, ActionRuntime } from './useHandleActions'

export { writeClipboard }

export const runCopy = async (action: WidgetAction & { type: 'copy' }, runtime: ActionRuntime, ctx: ActionContext): Promise<void> => {
  const { missing, text: filled } = fillRowText(action.text, runtime.customPayload ?? {}, true)
  const text = withPortalAddress(filled)
  ctx.message.destroy()
  if (missing || text === '') {
    ctx.notification.error({ description: t('app.common.actions.copy.empty'), message: t('app.common.actions.copy.failed-title') })

    return
  }
  if (await writeClipboard(text)) {
    ctx.notification.success({ description: action.successMessage ?? t('app.common.actions.copy.done'), message: t('app.common.actions.copy.done-title') })

    return
  }
  ctx.notification.error({ description: t('app.common.actions.copy.blocked'), message: t('app.common.actions.copy.failed-title') })
}
