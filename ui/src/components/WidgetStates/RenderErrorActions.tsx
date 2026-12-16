import { Button } from 'antd'
import { useMemo } from 'react'

import { t } from '../../i18n'
import { buildSupportDetails } from '../../utils/supportDetails'
import CopyDetailsButton from '../ErrorState/CopyDetailsButton'
import styles from '../ErrorState/ErrorState.module.css'

import { WidgetError } from './WidgetStates'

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
  return (
    <WidgetError onRetry={onRetry} subtitle={t('app.common.widget-states.render-error.plain')}>
      <div className={styles.actions}>
        <Button onClick={() => { window.location.reload() }}>{t('app.shell.errors.render.reload')}</Button>
        <CopyDetailsButton label={t('app.shell.errors.render.copy')} text={details} />
      </div>
    </WidgetError>
  )
}

export default RenderErrorActions
