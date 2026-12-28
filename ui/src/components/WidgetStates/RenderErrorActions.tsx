import { Button, Result } from 'antd'
import { useMemo } from 'react'

import { t } from '../../i18n'
import { isChunkLoadError } from '../../utils/staleChunkReload'
import { buildSupportDetails } from '../../utils/supportDetails'
import CopyDetailsButton from '../ErrorState/CopyDetailsButton'
import styles from '../ErrorState/ErrorState.module.css'

import { WidgetError } from './WidgetStates'
import widgetStyles from './WidgetStates.module.css'

/**
 * The card a widget shows when it threw while rendering. The sentence is plain and never carries the exception's
 * text; what a person can do is: Retry (draw it again), Reload page, and Copy details, which puts the address, the
 * identity, the time and the build on the clipboard together with the technical message, so the message reaches
 * the administrator without being drawn on the screen.
 */
export const RenderErrorActions = ({ error, onRetry, widgetId }: { error: Error; onRetry: () => void; widgetId?: string }) => {
  const details = useMemo(
    () => buildSupportDetails({ extra: [widgetId, error.message].filter((part): part is string => !!part), path: window.location.pathname }),
    [error, widgetId],
  )
  const copy = <CopyDetailsButton label={t('app.shell.errors.render.copy')} text={details} />
  // A part whose FILE could not be fetched: the browser keeps a failed import for the life of the tab, so drawing again asks for
  // nothing. ONE way on, reloading the page (an unsaved draft or a changed form makes the browser ask first).
  if (isChunkLoadError(error)) {
    return (
      <div className={widgetStyles.fileMissing} data-testid='widget-error'>
        <Result status='error' subTitle={t('app.shell.errors.chunk.text')} title={t('app.shell.errors.chunk.title')}>
          <div className={styles.actions}>
            <Button onClick={() => { window.location.reload() }} type='primary'>{t('app.shell.errors.render.reload')}</Button>
            {copy}
          </div>
        </Result>
      </div>
    )
  }
  return (
    <WidgetError onRetry={onRetry} subtitle={t('app.common.widget-states.render-error.plain')}>
      <div className={styles.actions}>
        <Button onClick={() => { window.location.reload() }}>{t('app.shell.errors.render.reload')}</Button>
        {copy}
      </div>
    </WidgetError>
  )
}

export default RenderErrorActions
