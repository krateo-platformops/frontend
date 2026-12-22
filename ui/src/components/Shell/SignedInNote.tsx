import { Alert, Button, Space } from 'antd'
import { useState } from 'react'

import { useTranslation } from '../../i18n'
import { signOut } from '../../utils/logout'
import { clearSignedInNote, readSignedInNote } from '../../utils/signedInNote'

import styles from './Shell.module.css'

/**
 * After a sign-in the page began by itself (pages/Auth), says whose session this is, above the page, with
 * the way out beside it. It stays until the person answers it: "That's me" removes it, "Not you? Sign out"
 * ends the session. Read once when the shell mounts; nothing here times out.
 */
const SignedInNote = () => {
  const { t } = useTranslation()
  const [note, setNote] = useState(readSignedInNote)
  if (note === null) { return null }
  const dismiss = () => {
    clearSignedInNote()
    setNote(null)
  }
  return (
    <Alert
      action={(
        <Space>
          <Button onClick={() => { clearSignedInNote(); void signOut('/login') }} size='small'>{t('app.auth.signed-in-as.sign-out')}</Button>
          <Button onClick={dismiss} size='small' type='primary'>{t('app.auth.signed-in-as.dismiss')}</Button>
        </Space>
      )}
      className={styles.signedInNote}
      role='status'
      showIcon
      title={t('app.auth.signed-in-as.text', { hasName: note.name === null ? 'no' : 'yes', name: note.name ?? '' })}
      type='info'
    />
  )
}

export default SignedInNote
