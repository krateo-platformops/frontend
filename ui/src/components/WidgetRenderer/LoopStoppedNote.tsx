import { Button } from 'antd'

import { useTranslation } from '../../i18n'

import styles from './WidgetRenderer.module.css'

/**
 * The line under a widget the read-loop guard stopped (hooks/useReadKeyGuard): it keeps its last good content and says
 * why it reads no more. On a page it is said once by the page (context/PageLoopNoticeContext), with `text` for several parts. A new action of the person lifts the stop by itself; the button does it at once.
 */
export const LoopStoppedNote = ({ onRetry, text }: { onRetry: () => void; text?: string }) => {
  const { t } = useTranslation()
  return (
    <div className={styles.loopStopped} role='status'>
      <span>{text ?? t('app.widgets.read-loop.stopped')}</span>
      <Button onClick={onRetry} size='small' type='link'>{t('app.common.failed-part.try-again')}</Button>
    </div>
  )
}
