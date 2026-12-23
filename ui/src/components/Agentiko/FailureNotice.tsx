/**
 * The failure notice: one notice under an assistant turn that ended without an answer (the request failed, the agent ended the task as failed,
 * or the stream broke off). What had arrived is shown above it unchanged. The sentence is plain; the technical words are behind Details.
 *
 * - "Try again" asks the same question once more, as an ordinary turn: one press only (the button is spent at the first click, a double click
 *   sends one question), and only on the last turn, so an old failure does not offer to repeat itself.
 * - When the session has ended (401), the button is "Sign in again" instead, which opens the sign-in window; asking again would fail again.
 * - When the turn had already done something (its action chips are above), the notice says those stay done and that trying again may repeat them.
 * - One live region: the notice is announced once, by its alert role.
 */
import { Alert, Button } from 'antd'
import { useState } from 'react'

import { useTranslation } from '../../i18n'

import styles from './AgentikoRail.module.css'
import type { AgentikoMessage } from './types'

export const FailureNotice = ({ disabled, message, onSignIn, onTryAgain }: { disabled: boolean; message: AgentikoMessage; onSignIn?: () => void; onTryAgain?: () => void }) => {
  const { t } = useTranslation()
  const [spent, setSpent] = useState(false)
  const { failure } = message
  if (!failure) { return null }
  const signedOut = failure.status === 401
  const handler = signedOut ? onSignIn : onTryAgain
  const act = failure.noRetry && !signedOut ? undefined : handler
  const done = (message.actions?.length ?? 0) > 0
  const label = signedOut ? t('app.agentiko.failure.sign-in') : t('app.agentiko.failure.try-again')

  return (
    <div className={styles.apClaim} data-testid='agentiko-failure'>
      <Alert
        description={failure.details || done || act
          ? (
            <>
              {done ? <p>{t('app.agentiko.failure.actions-stay')}</p> : null}
              {act
                ? (
                  <Button
                    disabled={disabled || spent}
                    onClick={() => {
                      setSpent(true)
                      act()
                    }}
                    size='small'
                  >
                    {label}
                  </Button>
                )
                : null}
              {failure.details
                ? (
                  <details>
                    <summary>{t('app.common.widget-states.details')}</summary>
                    <code>{failure.details}</code>
                  </details>
                )
                : null}
            </>
          )
          : undefined}
        role='alert'
        showIcon
        title={failure.message}
        type='error'
      />
    </div>
  )
}
