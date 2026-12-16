import { CheckOutlined, CopyOutlined } from '@ant-design/icons'
import { Button } from 'antd'
import { useEffect, useRef, useState } from 'react'
import { CopyToClipboard } from 'react-copy-to-clipboard-ts'

import { useTranslation } from '../../i18n'

import styles from './ErrorState.module.css'

/**
 * "Copy details for your administrator": puts the support line on the clipboard and says so in place (the
 * label turns to "Copied" and a polite status announces it), so a person who cannot see the change still
 * hears it. The text is the line as it was built when the error was shown, so its time is when the person met the error.
 */
export const CopyDetailsButton = ({ label, text: detailsText, type = 'default' }: { text: string; label?: string; type?: 'default' | 'primary' }) => {
  const { t } = useTranslation()
  const [copied, setCopied] = useState(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const action = label ?? t('app.shell.errors.copy.action')
  return (
    <>
      <CopyToClipboard
        onCopy={() => {
          setCopied(true)
          clearTimeout(timer.current)
          timer.current = setTimeout(() => setCopied(false), 2500)
        }}
        text={detailsText}
      >
        <Button icon={copied ? <CheckOutlined /> : <CopyOutlined />} type={type}>
          {copied ? t('app.shell.errors.copy.done') : action}
        </Button>
      </CopyToClipboard>
      <span aria-live='polite' className={styles.srOnly} role='status'>{copied ? t('app.shell.errors.copy.done') : ''}</span>
    </>
  )
}

export default CopyDetailsButton
