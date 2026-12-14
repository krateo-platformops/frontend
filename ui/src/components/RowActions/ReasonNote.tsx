import { Tooltip } from 'antd'
import type { ReactNode } from 'react'

import styles from './ReasonNote.module.css'

/**
 * The reason a control is disabled, reachable by hand and by assistive tech. antd draws a disabled
 * button with pointer events off, so it gets no hover and no focus of its own: the note rides on a
 * wrapper that is a tab stop (the disabled control is not), opens on focus as well as on hover (antd's
 * Tooltip opens on hover alone by default), and antd names the note as the wrapper's description while
 * it shows. Without a reason there is nothing to say and the control is returned as it is.
 */
const ReasonNote = ({ children, reason }: { children: ReactNode; reason?: string }) => {
  if (!reason) { return <>{children}</> }

  return (
    <Tooltip title={reason} trigger={['hover', 'focus']}>
      <span className={styles.noted} tabIndex={0}>{children}</span>
    </Tooltip>
  )
}

export default ReasonNote
