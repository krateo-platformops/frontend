import { Tooltip } from 'antd'
import type { ReactNode } from 'react'

import { isOpenTabListed, useOpenTab } from '../context/openTab'

/**
 * What a control does on a tab it is switched off for: `disabledOnTabs` lists the tab keys, `disabledOnTabsReason` says why
 * (a catalog message the renderer has already resolved, with its params). Client-side and read from the open tab, so a
 * switch of tabs changes nothing in the data and refetches nothing.
 */
export const useDisabledOnTabs = (listed: readonly string[] | undefined): boolean => isOpenTabListed(useOpenTab(), listed)

/**
 * The reason beside a control that is off on this tab. A disabled control takes no pointer events and no focus, so the
 * reason rides on a wrapper that is a tab stop only while the control is off (as on a disabled Button), and opens on focus
 * as well as hover. Not off: the control as it is, with no wrapper.
 */
export const TabDisabledNote = ({ children, off, reason }: { children: ReactNode; off: boolean; reason?: string }) => {
  if (!off || !reason) { return <>{children}</> }

  return (
    <Tooltip title={reason} trigger={['hover', 'focus']}>
      <span style={{ display: 'inline-block' }} tabIndex={0}>{children}</span>
    </Tooltip>
  )
}
