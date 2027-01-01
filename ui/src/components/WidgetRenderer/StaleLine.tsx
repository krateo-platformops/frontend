import { Alert, Button } from 'antd'
import { useEffect, useRef, useState } from 'react'

import { useTranslation } from '../../i18n'

import styles from './WidgetRenderer.module.css'

/**
 * The one line that says parts of what is on screen may be out of date (context/StaleNoteContext), however many they are. `count`: the
 * affected parts of this content; `frame`: the portal's own header or menu is affected too. The button is busy until every part has
 * answered, so a second press cannot read them twice. `data-stale-line`: a page that keeps something in its top corner places the line
 * below it (public/PublicPage.module.css).
 */
export const StaleLine = ({ count, frame, onRetry }: { count: number; frame: boolean; onRetry: () => Promise<unknown> }) => {
  const { t } = useTranslation()
  const [reading, setReading] = useState(false)
  const mounted = useRef(true)
  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  const here = frame ? t('app.widgets.stale-serve.here-and-frame-title') : t('app.widgets.stale-serve.here-title', { count })
  const readAgain = () => {
    setReading(true)
    void onRetry().finally(() => {
      if (mounted.current) { setReading(false) }
    })
  }
  return (
    <Alert
      action={<Button loading={reading} onClick={readAgain} size='small'>{t('app.common.failed-part.try-again')}</Button>}
      className={styles.staleLine}
      data-stale-line
      role='status'
      showIcon
      title={(
        <>
          <strong>{count > 0 ? here : t('app.widgets.stale-serve.frame-title')}.</strong>
          {' '}
          {t('app.widgets.stale-serve.here-text')}
        </>
      )}
      type='warning'
    />
  )
}
