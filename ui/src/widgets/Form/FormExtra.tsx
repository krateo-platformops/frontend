import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button, Space } from 'antd'
import { useNavigate } from 'react-router'

import { dismissButtonProps } from '../../components/DismissButton'
import { t } from '../../i18n'
import { carryScopeParams } from '../../utils/navigation'
import { closeModal } from '../Modal/Modal'
import { useModalContext } from '../Modal/ModalContext'

import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'

interface FormExtraProps {
  // The status shown left of the buttons: what still needs attention (AttentionStatus).
  attention?: React.ReactNode
  buttonConfig?: WidgetType['spec']['widgetData']['buttonConfig']
  /** the primary button is danger-styled: the form's submit is destructive (`typedConfirmation`) */
  danger?: boolean | undefined
  disabled?: boolean | undefined
  form?: string | undefined
  loading?: boolean
  // When set, a "Save draft" button is shown between Cancel and the primary; it is a
  // plain (htmlType='button') button so it does NOT trigger form validation — clicking
  // it persists the current field values as-is. Only wired for the inline (non-drawer)
  // render; the drawer omits it.
  onDraft?: (() => unknown) | undefined
  // Disables ONLY the primary (submit) button while leaving Cancel/Reset usable — used by
  // `submitDisabledWhenPristine` so an unchanged form (e.g. a version picker still on the
  // current version) can't submit a no-op.
  submitDisabled?: boolean | undefined
  // Overrides the primary (submit) button label — used by review-before-submit so the
  // Configure step's button reads "Review →" while the final Review-step button keeps
  // the real create label.
  submitLabel?: string | undefined
}

/**
 * The Form's action bar: Save draft pinned LEFT, Cancel/Reset + primary grouped RIGHT (mockup
 * `.actionbar` split). With no draft action (e.g. the drawer render) the left slot is an empty
 * spacer, so the right group stays right-aligned.
 *
 * Two opt-ins of `buttonConfig`, each absent by default (Form.presentationUnchanged.test.tsx):
 * `secondary.hidden` drops the Reset/Cancel button, and `primary.block` makes the primary span the
 * bar, any other button stacked above it; `primary.size` is the primary's antd `size`.
 */
export const FormExtra = ({ attention, buttonConfig, danger = false, disabled = false, form, loading, onDraft, submitDisabled = false, submitLabel }: FormExtraProps): React.ReactNode => {
  const navigate = useNavigate()
  // When `secondary.navigateTo` is set the secondary button is a Cancel that
  // navigates (SPA) instead of resetting the form. It leaves without deleting anything, so it
  // takes the DISMISS role (C26): the neutral default outline, as a Reset is (a Reset clears unsaved
  // input on the spot; it neither leaves nor deletes anything stored).
  const secondaryNav = buttonConfig?.secondary?.navigateTo
  // `secondary.closesDialog`: in a Modal the secondary is a Cancel that closes it (the same dismiss role, and the same Cancel text as the
  // drawer's). Outside a Modal the flag says nothing and the button resets as it does.
  const { insideModal } = useModalContext()
  const closesDialog = Boolean(buttonConfig?.secondary?.closesDialog) && insideModal
  const dismisses = Boolean(secondaryNav) || closesDialog
  let onDismiss: (() => void) | undefined
  if (closesDialog) {
    onDismiss = () => { closeModal() }
  } else if (secondaryNav) {
    onDismiss = () => { void navigate(carryScopeParams(secondaryNav)) }
  }
  const primaryConfig = buttonConfig?.primary
  const draft = onDraft
    ? (
      <Button
        disabled={disabled}
        htmlType='button'
        icon={buttonConfig?.draft?.icon ? <FontAwesomeIcon icon={buttonConfig?.draft?.icon as IconProp} /> : undefined}
        onClick={() => { void onDraft() }}
        type='default'
      >
        {buttonConfig?.draft?.label || t('app.widgets.form.save-draft')}
      </Button>
    )
    : null
  const secondary = buttonConfig?.secondary?.hidden
    ? null
    : (
      <Button
        {...(dismisses ? dismissButtonProps : {})}
        disabled={disabled}
        form={form}
        htmlType={dismisses ? 'button' : 'reset'}
        icon={buttonConfig?.secondary?.icon ? <FontAwesomeIcon icon={buttonConfig?.secondary?.icon as IconProp} /> : undefined}
        onClick={onDismiss}
        type='default'
      >
        {buttonConfig?.secondary?.label || t(closesDialog ? 'app.widgets.form.drawer-cancel' : 'app.widgets.form.reset')}
      </Button>
    )
  const primary = (
    <Button
      block={primaryConfig?.block || undefined}
      danger={danger || undefined}
      disabled={submitDisabled}
      form={form}
      htmlType='submit'
      icon={primaryConfig?.icon ? <FontAwesomeIcon icon={primaryConfig.icon as IconProp} /> : undefined}
      loading={loading}
      size={primaryConfig?.size}
      type='primary'
    >
      {submitLabel ?? (primaryConfig?.label || t('app.widgets.form.submit'))}
    </Button>
  )

  if (primaryConfig?.block) {
    return <div className={styles.actionColumn}>{attention}{draft}{secondary}{primary}</div>
  }
  return (
    <div className={styles.actionRow}>
      <div className={styles.actionLeft}>
        {draft}
        {attention}
      </div>
      <Space>
        {secondary}
        {primary}
      </Space>
    </div>
  )
}
