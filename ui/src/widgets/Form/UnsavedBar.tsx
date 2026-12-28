import { Button, Space } from 'antd'

import ReasonNote from '../../components/RowActions/ReasonNote'
import { t, useTranslation } from '../../i18n'

import type { ChangeModel } from './changeModel'
import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'

interface UnsavedBarProps {
  buttonConfig?: WidgetType['spec']['widgetData']['buttonConfig']
  /** the primary is danger-styled: the form's submit is destructive (`typedConfirmation`) */
  danger?: boolean | undefined
  /** the form is locked (a write is on its way) */
  disabled: boolean
  form: string
  /** the primary is busy: the write is on its way */
  loading: boolean
  /** what differs from what the form opened with */
  changes: ChangeModel
  /** puts every value back to what the form opened with */
  onDiscard: () => void
  submitDisabled: boolean
  submitDisabledReason?: string | undefined
  submitRetry?: (() => void) | undefined
}

/**
 * The action bar of a form with `unsavedChangesBar`, drawn once a value differs from what the form opened
 * with (nothing before, so the Form's pinned strip is empty and hidden, `.extra:empty`): how many and which, with Discard (every value back) and Save (the form's
 * primary button, so its label, icon and submit are the CR's own). It sits where the action bar does,
 * pinned to the bottom of the window (`.extra`). Whatever is counted is a value the person can see: a
 * secret is counted, never named (changeModel.ts).
 */
export const UnsavedBar = ({ buttonConfig, changes, danger, disabled, form, loading, onDiscard, submitDisabled, submitDisabledReason, submitRetry }: UnsavedBarProps): React.ReactNode => {
  useTranslation()
  if (changes.changed === 0) { return null }
  const names = changes.rows.filter((row) => row.changed).map((row) => row.field).join(', ')
  const primary = buttonConfig?.primary
  return (
    <section aria-label={t('app.widgets.form.unsaved-bar-label')} className={styles.actionRow} data-form-unsaved-bar>
      <div className={styles.actionLeft}>
        <span className={styles.unsaved} data-form-unsaved>
          <span aria-hidden='true' className={styles.unsavedDot} />
          <span aria-live='polite' role='status'>{t('app.widgets.form.drawer-unsaved', { count: changes.changed })}</span>
        </span>
        <span className={styles.unsavedNames} title={names}>{names}</span>
      </div>
      <Space>
        <Button disabled={disabled} htmlType='button' onClick={onDiscard}>{buttonConfig?.secondary?.label || t('app.widgets.form.unsaved-discard')}</Button>
        <ReasonNote reason={submitDisabled ? submitDisabledReason : undefined} retry={submitDisabled ? submitRetry : undefined}>
          <Button danger={danger || undefined} disabled={submitDisabled} form={form} htmlType='submit' loading={loading} type='primary'>
            {primary?.label || t('app.widgets.form.save')}
          </Button>
        </ReasonNote>
      </Space>
    </section>
  )
}
