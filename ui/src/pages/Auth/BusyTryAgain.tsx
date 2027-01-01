import { Button } from 'antd'
import { useId } from 'react'

import BusyWait from '../../components/BusyWait'
import { useTranslation } from '../../i18n'
import { useSecondsUntil } from '../../utils/signInHold'

import styles from './SignInResult.module.css'

/** The one way on after a busy sign-in: "Try again", locked for the wait the service named, with the seconds left under it. It never presses itself. */
const BusyTryAgain = ({ onTryAgain, retryAt }: { onTryAgain: () => void; retryAt: number | undefined }) => {
  const { t } = useTranslation()
  const waitId = useId()
  const wait = useSecondsUntil(retryAt)
  return (
    <div className={styles.busy}>
      <Button aria-describedby={waitId} disabled={wait > 0} onClick={onTryAgain} type='primary'>{t('app.auth.sign-in-busy.try-again')}</Button>
      <BusyWait id={waitId} seconds={wait} />
    </div>
  )
}

export default BusyTryAgain
