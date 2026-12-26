import useApp from 'antd/es/app/useApp'

import { closeModal } from '../widgets/Modal/Modal'
import { useModalContext } from '../widgets/Modal/ModalContext'

import { type AwaitHandlers, type AwaitView, type AwaitWindow, openAwaitWindow } from './awaitWindow'
import type { ActionContext } from './useHandleActions'

/** What an action context knows about the Shell's Modal. `insideModal` is true when the widget runs inside it,
 * so a finished write then closes the Modal, not a Drawer. Optional: a context built without it is outside one. */
export interface ModalHost {
  closeModal?: typeof closeModal
  insideModal?: boolean
  /** Opens the window of an `ops` entry that waits (hooks/awaitWindow.tsx); absent, the wait still happens, with no window. */
  waitWindow?: (view: AwaitView, handlers: AwaitHandlers) => AwaitWindow
}

export const useModalHost = (): ModalHost => {
  const { modal } = useApp()

  return { closeModal, insideModal: useModalContext().insideModal, waitWindow: (view, handlers) => openAwaitWindow(modal, view, handlers) }
}

/** Closes the container hosting the widget that finished a write: the Modal when inside one, else the Drawer
 * (a no-op when none is open, e.g. an inline Form). Never both. */
export const closeHost = (ctx: Pick<ActionContext, 'closeDrawer' | 'closeModal' | 'insideModal'>): void => {
  if (ctx.insideModal) {
    ctx.closeModal?.()

    return
  }
  ctx.closeDrawer()
}
