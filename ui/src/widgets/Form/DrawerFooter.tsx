import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button, Space } from 'antd'
import { useNavigate } from 'react-router'

import { dismissButtonProps } from '../../components/DismissButton'
import ReasonNote from '../../components/RowActions/ReasonNote'
import { t, useTranslation } from '../../i18n'
import { carryScopeParams } from '../../utils/navigation'

import { cancelDestinationOf } from './cancelNavigation'
import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'

interface DrawerFooterProps {
  /** what still needs the person (AttentionStatus), left of the count */
  attention?: React.ReactNode
  buttonConfig?: WidgetType['spec']['widgetData']['buttonConfig']
  /** the primary is busy: the write is on its way */
  busy: boolean
  /** how many values differ from what the form opened with */
  changed: number
  /** the primary is danger-styled: the form's submit is destructive (`typedConfirmation`) */
  danger?: boolean | undefined
  /** the form is locked (its write is waiting for an event) */
  disabled: boolean
  form: string
  /** leaves the drawer through its own way out, so a guard on it covers this too */
  onCancel: () => void
  /** "Back" from the Review to the fields */
  onBack: () => void
  /** "Save N changes" on the Review */
  onSave: () => void
  /** the first button is "Review changes" and the primary is on the Review */
  reviewing: boolean
  /** the form has a Review step to go to */
  reviewable: boolean
  /** the Review's save button (reviewing); `submitDisabled` is the edit step's primary */
  saveDisabled?: boolean
  /** the form's `secondaryActions` ("Test connection"): they run with the current values, so they stay while it is edited */
  secondaryActions?: React.ReactNode
  submitDisabled: boolean
  submitDisabledReason?: string | undefined
  submitRetry?: (() => void) | undefined
}

/**
 * The actions of a form in a drawer, under its fields (mockup "Editing in a drawer"): how many values
 * have changed on the left, Cancel and the primary on the right, with the form's `secondaryActions` before them (they wrap under each other when the drawer is narrow). Over the Review the buttons are Back and
 * "Save N changes". Cancel is the form's `secondary` button as the CR set it (its label, its icon, its
 * `navigateTo`, hidden), and with none of those leaves the drawer.
 */
export const DrawerFooter = ({ attention, busy, buttonConfig, changed, danger, disabled, form, onBack, onCancel, onSave, reviewable, reviewing, saveDisabled = false, secondaryActions, submitDisabled, submitDisabledReason, submitRetry }: DrawerFooterProps): React.ReactNode => {
  useTranslation()
  const navigate = useNavigate()
  const secondary = buttonConfig?.secondary
  const primary = buttonConfig?.primary
  const icon = (name: string | undefined) => (name ? <FontAwesomeIcon icon={name as IconProp} /> : undefined)

  const leave = () => {
    const to = cancelDestinationOf({ navigateBack: secondary?.navigateBack, navigateTo: secondary?.navigateTo })
    if (to?.kind === 'back') {
      void navigate(-1)
    } else if (to) {
      void navigate(carryScopeParams(to.path))
    } else {
      onCancel()
    }
  }

  let left: React.ReactNode = null
  if (changed > 0) {
    left = (
      <span className={styles.unsaved} data-form-unsaved>
        <span aria-hidden='true' className={styles.unsavedDot} />
        {t('app.widgets.form.drawer-unsaved', { count: changed })}
      </span>
    )
  }

  let buttons: React.ReactNode
  if (reviewing) {
    buttons = (
      <>
        <Button disabled={busy} htmlType='button' onClick={onBack}>{t('app.widgets.form.drawer-back')}</Button>
        <Button danger={danger || undefined} disabled={saveDisabled} htmlType='button' loading={busy} onClick={onSave} type='primary'>
          {primary?.label || t('app.widgets.form.drawer-save', { count: changed })}
        </Button>
      </>
    )
  } else {
    const cancel = secondary?.hidden
      ? null
      : (
        <Button
          {...dismissButtonProps}
          disabled={disabled}
          htmlType='button'
          icon={icon(secondary?.icon)}
          onClick={() => { leave() }}
        >
          {secondary?.label || t('app.widgets.form.drawer-cancel')}
        </Button>
      )
    let submitLabel = primary?.label || t('app.widgets.form.submit')
    if (reviewable) { submitLabel = buttonConfig?.review?.label || t('app.widgets.form.drawer-review') }
    buttons = (
      <>
        {secondaryActions}
        {cancel}
        <ReasonNote reason={submitDisabled ? submitDisabledReason : undefined} retry={submitDisabled ? submitRetry : undefined}><Button danger={danger || undefined} disabled={submitDisabled} form={form} htmlType='submit' icon={icon(primary?.icon)} loading={busy} type='primary'>{submitLabel}</Button></ReasonNote>
      </>
    )
  }

  return (
    <div className={styles.drawerFooter} data-form-drawer-footer>
      <div className={styles.actionLeft}>
        {attention}
        {left}
      </div>
      <Space className={styles.drawerButtons} wrap>{buttons}</Space>
    </div>
  )
}
