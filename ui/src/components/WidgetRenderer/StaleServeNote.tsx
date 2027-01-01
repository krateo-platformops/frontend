import { Alert, Button } from 'antd'

import { useTranslation } from '../../i18n'

import styles from './WidgetRenderer.module.css'

/**
 * The warning under a widget whose answer says it may be out of date (hooks/widgetRequest `saysMayBeOld`) and that has no page, drawer or
 * window around it to say it: there, one line speaks for all of them (context/StaleNoteContext). The button reads it again.
 */
export const StaleServeNote = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation()
  return (
    <Alert
      action={<Button onClick={onRetry} size='small'>{t('app.common.failed-part.try-again')}</Button>}
      className={styles.loopStopped}
      description={t('app.widgets.stale-serve.here-text')}
      role='status'
      showIcon
      title={t('app.widgets.stale-serve.title')}
      type='warning'
    />
  )
}
