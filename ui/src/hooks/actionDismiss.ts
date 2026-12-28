import { askToLeave } from '../utils/leaveGuard'

import { closeHost } from './closeHost'
import type { ActionContext } from './useHandleActions'

/**
 * The `dismiss` action: close the drawer or dialog the button stands in, and write nothing.
 *
 * Inside a dialog it closes the dialog. Otherwise it closes the drawer, asking first when a form in the drawer holds
 * unsaved input (the same question the X and the mask ask, utils/leaveGuard.ts). On a page with neither open it does
 * nothing, and says nothing: a Close that has nothing to close is not an error.
 */
export const runDismiss = (ctx: Pick<ActionContext, 'closeDrawer' | 'closeModal' | 'insideModal'>): void => {
  if (ctx.insideModal) {
    closeHost(ctx)

    return
  }
  const close = () => { closeHost(ctx) }
  if (!askToLeave('drawer', close)) { close() }
}
