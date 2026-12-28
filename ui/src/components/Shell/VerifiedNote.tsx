import { Alert } from 'antd'
import { useState } from 'react'

import { useTranslation } from '../../i18n'
import { takeVerifiedNote } from '../../stepup/verifiedNote'

import styles from './Shell.module.css'

/**
 * After a verification by full page that reopens nothing: says so above the page, until the person closes it. Read once when the shell mounts
 * (stepup/verifiedNote.ts); nothing here times out, and nothing was sent.
 */
const VerifiedNote = () => {
  const { t } = useTranslation()
  const [after, setAfter] = useState(takeVerifiedNote)
  if (after === null) { return null }
  return (
    <Alert
      className={styles.signedInNote}
      closable
      onClose={() => { setAfter(null) }}
      role='status'
      showIcon
      title={t(after === 'form' ? 'app.stepup.back.form' : 'app.stepup.back.again')}
      type='info'
    />
  )
}

export default VerifiedNote
