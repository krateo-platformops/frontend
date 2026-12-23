/**
 * The failure notice: one line under an assistant turn that ended without an answer (the request failed, or the stream broke off), with
 * "Try again", which asks the same question once more as an ordinary turn. What had arrived is shown above it unchanged: nothing of the
 * answer so far is lost. antd `Alert type='error'` like the rail's other notices, so it takes the theme in both modes.
 */
import { Alert, Button } from 'antd'

import { useTranslation } from '../../i18n'

import styles from './AgentikoRail.module.css'
import type { AgentikoMessage } from './types'

export const FailureNotice = ({ disabled, message, onTryAgain }: { disabled: boolean; message: AgentikoMessage; onTryAgain?: () => void }) => {
  const { t } = useTranslation()
  if (!message.failure) { return null }

  return (
    <div className={styles.apClaim} data-testid='agentiko-failure'>
      <Alert
        action={onTryAgain ? <Button disabled={disabled} onClick={onTryAgain} size='small'>{t('app.agentiko.failure.try-again')}</Button> : undefined}
        role='alert'
        showIcon
        title={message.failure.message}
        type='error'
      />
    </div>
  )
}
