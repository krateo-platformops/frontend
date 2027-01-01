import { useTranslation } from '../../i18n'

import styles from './BusyWait.module.css'

/** Keeps the line's height while it says nothing. */
const EMPTY_LINE = '\u00a0'

/** Why "Try again" is still locked after a busy sign-in: the seconds left, beside the button. Not read aloud every second. */
const BusyWait = ({ align = 'center', id, seconds }: { align?: 'center' | 'start'; id?: string; seconds: number }) => {
  const { t } = useTranslation()
  return (
    <p aria-live='off' className={align === 'start' ? `${styles.wait} ${styles.start}` : styles.wait} data-testid='sign-in-busy-wait' id={id}>
      {seconds > 0 ? t('app.auth.sign-in-busy.wait', { seconds }) : EMPTY_LINE}
    </p>
  )
}

export default BusyWait
