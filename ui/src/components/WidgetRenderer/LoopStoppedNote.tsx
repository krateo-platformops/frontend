import { Alert, Button } from 'antd'

import { useTranslation } from '../../i18n'

import styles from './WidgetRenderer.module.css'

/**
 * The warning for a widget the read-loop guard stopped (hooks/useReadKeyGuard): it keeps its last good content and says
 * why it reads no more. A new action of the person lifts the stop by itself; the button does it at once. On a page it is
 * said once by the page (context/PageLoopNoticeContext), under the title, with `title` and `text` for several parts;
 * a widget with no page around it says it itself, with the one-part sentence.
 */
export const LoopStoppedNote = ({ onRetry, text, title }: { onRetry: () => void; text?: string; title?: string }) => {
  const { t } = useTranslation()
  return (
    <Alert
      action={<Button onClick={onRetry} size='small'>{t('app.common.failed-part.try-again')}</Button>}
      className={styles.loopStopped}
      description={text}
      role='status'
      showIcon
      title={title ?? t('app.widgets.read-loop.stopped')}
      type='warning'
    />
  )
}
