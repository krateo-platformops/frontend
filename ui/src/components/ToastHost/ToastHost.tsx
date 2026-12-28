import { App as AntdApp, Grid } from 'antd'
import type { ReactNode } from 'react'
import { useMemo } from 'react'

import { layout } from '../../theme/tokens'

/** Where the App's notifications appear: the top on a phone, where a bottom corner covers the controls, the bottom left elsewhere. */
export const toastPlacement = (phone: boolean): 'bottomLeft' | 'top' => (phone ? 'top' : 'bottomLeft')

/**
 * THE ONE PLACE A NOTIFICATION'S PLACEMENT IS DECIDED. antd's `<App>` hands every `App.useApp().notification` its `notification` config, and a call that
 * names no `placement` of its own takes that one, so no call in the tree says where it appears (a test reads the source and goes red if one does).
 * Phone is the width Shell calls narrow (below md, 768px), read from the window as it is NOW: turning the phone moves the next notification.
 * antd's static `notification` / `message` do not read this and are not used (the same test).
 */
/** On a phone the notification hangs just under the app header, so the header's controls (and a drawer's title with its close X, which starts there) stay free. */
const PHONE_TOP = layout.headerHeight + 8

const ToastHost = ({ children, className }: { children: ReactNode; className?: string }) => {
  const phone = Grid.useBreakpoint().md === false
  const notification = useMemo(() => (phone ? { placement: toastPlacement(true), top: PHONE_TOP } : { placement: toastPlacement(false) }), [phone])
  return <AntdApp className={className} notification={notification}>{children}</AntdApp>
}

export default ToastHost
