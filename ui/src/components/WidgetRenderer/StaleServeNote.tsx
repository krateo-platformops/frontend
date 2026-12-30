import { Alert, Button } from 'antd'
import { useEffect, useState } from 'react'

import { useTranslation } from '../../i18n'

import styles from './WidgetRenderer.module.css'

/**
 * How long an answer snowplow served marked `stale` may stand before the widget says it may be out of date. Most stale answers are
 * replaced within seconds: snowplow serves what it kept, refreshes it, and the live refresh reads the new one. One that stays is one
 * whose refresh failed (an edit that broke its expression, a source that no longer answers) or that nothing will replace.
 */
export const STALE_SERVE_GRACE_MS = 10_000

/**
 * True once the answer the widget shows has been a `stale` one (hooks/widgetRequest `staleServe`) for STALE_SERVE_GRACE_MS. Each new
 * answer starts the wait again (`answeredAt`); a fresh one ends it.
 */
export const useLastingStaleServe = (staleServe: boolean, answeredAt: number): boolean => {
  const [lasting, setLasting] = useState<number | undefined>(undefined)
  useEffect(() => {
    if (!staleServe) { return undefined }
    const timer = setTimeout(() => { setLasting(answeredAt) }, STALE_SERVE_GRACE_MS)
    return () => { clearTimeout(timer) }
  }, [staleServe, answeredAt])
  return staleServe && lasting === answeredAt
}

/**
 * The warning under a widget whose answer stayed `stale` (frontend#1525): snowplow kept serving the content it read before because it
 * could not read it again, and without this nothing said so. The button reads it again.
 */
export const StaleServeNote = ({ onRetry }: { onRetry: () => void }) => {
  const { t } = useTranslation()
  return (
    <Alert
      action={<Button onClick={onRetry} size='small'>{t('app.common.failed-part.try-again')}</Button>}
      className={styles.loopStopped}
      description={t('app.widgets.stale-serve.text')}
      role='status'
      showIcon
      title={t('app.widgets.stale-serve.title')}
      type='warning'
    />
  )
}
