import { CheckOutlined, CopyOutlined, ExclamationCircleOutlined } from '@ant-design/icons'
import { Button, Input, Popover } from 'antd'
import { useEffect, useRef, useState } from 'react'

import { useTranslation } from '../../i18n'
import { writeClipboard } from '../../utils/writeClipboard'

import styles from './ErrorState.module.css'

/**
 * "Copy details for your administrator": puts the support line on the clipboard and says so in place (the
 * label turns to "Copied" and a polite status announces it), so a person who cannot see the change still
 * hears it. The text is the line as it was built when the error was shown, so its time is when the person met the error.
 *
 * When the browser will not copy (a page served over plain http has no clipboard, or the person refused it) it does
 * NOT say "Copied": it says so, and shows the line selected in a box beside the button, to copy by hand. The
 * label is the button's own, so the person is never told something that did not happen.
 */
export const CopyDetailsButton = ({ label, text: detailsText, type = 'default' }: { text: string; label?: string; type?: 'default' | 'primary' }) => {
  const { t } = useTranslation()
  const [state, setState] = useState<'copied' | 'failed' | 'idle'>('idle')
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const action = label ?? t('app.shell.errors.copy.action')
  const settle = (worked: boolean) => {
    setState(worked ? 'copied' : 'failed')
    if (worked) {
      timer.current = setTimeout(() => { setState('idle') }, 2500)
    }
  }
  const copy = async () => {
    clearTimeout(timer.current)
    settle(await writeClipboard(detailsText))
  }
  const dismissOnEscape = (key: string) => {
    if (key === 'Escape') {
      setState('idle')
    }
  }
  const copied = state === 'copied'
  const icons = { copied: <CheckOutlined />, failed: <ExclamationCircleOutlined />, idle: <CopyOutlined /> }
  const spoken = { copied: t('app.shell.errors.copy.done'), failed: t('app.common.actions.copy.failed-title'), idle: '' }
  return (
    <>
      <Popover
        content={(
          <div className={styles.copyFailed}>
            <p>{t('app.common.actions.copy.blocked')}</p>
            <Input.TextArea aria-label={action} autoFocus autoSize={{ maxRows: 6, minRows: 2 }} onFocus={(event) => { event.target.select() }} onKeyDown={(event) => { dismissOnEscape(event.key) }} readOnly value={detailsText} />
          </div>
        )}
        destroyOnHidden
        open={state === 'failed'}
        placement='bottom'
        title={t('app.common.actions.copy.failed-title')}
        trigger={[]}
      >
        <Button icon={icons[state]} onClick={() => { void copy() }} type={type}>
          {copied ? t('app.shell.errors.copy.done') : action}
        </Button>
      </Popover>
      <span aria-live='polite' className={styles.srOnly} role='status'>{spoken[state]}</span>
    </>
  )
}

export default CopyDetailsButton
