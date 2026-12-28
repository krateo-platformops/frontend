import { Button, Tooltip } from 'antd'
import type { ReactNode } from 'react'

import { t } from '../../i18n'

import styles from './ReasonNote.module.css'

/**
 * The reason a control is disabled, reachable by hand and by assistive tech. antd draws a disabled
 * button with pointer events off, so it gets no hover and no focus of its own: the note rides on a
 * wrapper that is a tab stop (the disabled control is not), opens on focus as well as on hover (antd's
 * Tooltip opens on hover alone by default), and antd names the note as the wrapper's description while
 * it shows. Without a reason there is nothing to say and the control is returned as it is.
 *
 * `retry`: when the reason is one that may pass by itself (a service that did not answer), a "Try again" button stands beside the control,
 * so the person is not left with a greyed button and no way to ask again.
 */
const ReasonNote = ({ children, reason, retry }: { children: ReactNode; reason?: string; retry?: (() => void) | undefined }) => {
  if (!reason) { return <>{children}</> }

  const note = (
    <Tooltip title={reason} trigger={['hover', 'focus']}>
      <span className={styles.noted} tabIndex={0}>{children}</span>
    </Tooltip>
  )
  if (!retry) { return note }

  return (
    <>
      {note}
      <Button htmlType='button' onClick={retry} size='small' type='link'>{t('app.common.failed-part.try-again')}</Button>
    </>
  )
}

export default ReasonNote
