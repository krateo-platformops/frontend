import type { IconProp } from '@fortawesome/fontawesome-svg-core'
import { FontAwesomeIcon } from '@fortawesome/react-fontawesome'
import { Button, Space } from 'antd'
import { useNavigate } from 'react-router'

import { dismissButtonProps } from '../../components/DismissButton'
import ReasonNote from '../../components/RowActions/ReasonNote'
import WidgetRenderer from '../../components/WidgetRenderer'
import { t } from '../../i18n'
import type { ResourcesRefs } from '../../types/Widget'
import { askToReset } from '../../utils/leaveGuard'
import { carryScopeParams } from '../../utils/navigation'
import { getEndpointUrl } from '../../utils/utils'
import { useDrawerContext } from '../Drawer/DrawerContext'
import { closeModal } from '../Modal/Modal'
import { useModalContext } from '../Modal/ModalContext'

import { cancelDestinationOf } from './cancelNavigation'
import styles from './Form.module.css'
import type { Form as WidgetType } from './Form.type'

interface FormExtraProps {
  // The status shown left of the buttons: what still needs attention (AttentionStatus).
  attention?: React.ReactNode
  buttonConfig?: WidgetType['spec']['widgetData']['buttonConfig']
  /** the primary button is danger-styled: the form's submit is destructive (`typedConfirmation`) */
  danger?: boolean | undefined
  disabled?: boolean | undefined
  /** the buttons of `secondaryActions`: each runs an action with the form's current values; drawn left of the Reset/Cancel button */
  secondaryActions?: React.ReactNode
  /** the endpoints of `buttonConfig.extraRefIds` that can be drawn, in order: nested widgets left of the secondary button */
  extraEndpoints?: string[]
  form?: string | undefined
  loading?: boolean
  /** the form has no field a Reset could reset: the Reset is greyed, with its reason (a Cancel, which is not a Reset, is never greyed by this) */
  nothingToReset?: boolean | undefined
  // When set, a "Save draft" button is shown between Cancel and the primary; it is a
  // plain (htmlType='button') button so it does NOT trigger form validation — clicking
  // it persists the current field values as-is. Only wired for the inline (non-drawer)
  // render; the drawer omits it.
  onDraft?: (() => unknown) | undefined
  // Disables ONLY the primary (submit) button while leaving Cancel/Reset usable — used by
  // `submitDisabledWhenPristine` so an unchanged form (e.g. a version picker still on the
  // current version) can't submit a no-op.
  submitDisabled?: boolean | undefined
  // Why the primary is disabled, when it is (a service the installation does not list): reachable by hand and by assistive tech.
  submitDisabledReason?: string | undefined
  submitRetry?: (() => void) | undefined
  // Overrides the primary (submit) button label — used by review-before-submit so the
  // Configure step's button reads "Review →" while the final Review-step button keeps
  // the real create label.
  submitLabel?: string | undefined
}

/**
 * The endpoints of `buttonConfig.extraRefIds`, in order. An id that names no ref, or a ref the caller may not read, is left out
 * (as Card leaves out its slots), so the bar is then exactly as it would be without it.
 */
export const extraEndpointsOf = (ids: string[] | undefined, resourcesRefs: ResourcesRefs, deniedRefIds: string[] | undefined): string[] =>
  (ids ?? []).filter((id) => !deniedRefIds?.includes(id)).flatMap((id) => getEndpointUrl(id, resourcesRefs) ?? [])

/**
 * The Form's action bar: Save draft pinned LEFT, Cancel/Reset + primary grouped RIGHT (mockup
 * `.actionbar` split). With no draft action (e.g. the drawer render) the left slot is an empty
 * spacer, so the right group stays right-aligned.
 *
 * Two opt-ins of `buttonConfig`, each absent by default (Form.presentationUnchanged.test.tsx):
 * `secondary.hidden` drops the Reset/Cancel button, and `primary.block` makes the primary span the
 * bar, any other button stacked above it; `primary.size` is the primary's antd `size`.
 */
export const FormExtra = ({ attention, buttonConfig, danger = false, disabled = false, extraEndpoints = [], form, loading, nothingToReset = false, onDraft, secondaryActions, submitDisabled = false, submitDisabledReason, submitLabel, submitRetry }: FormExtraProps): React.ReactNode => {
  const navigate = useNavigate()
  // When `secondary.navigateTo` is set the secondary button is a Cancel that
  // navigates (SPA) instead of resetting the form. It leaves without deleting anything, so it
  // takes the DISMISS role (C26): the neutral default outline, as a Reset is (a Reset clears unsaved
  // input on the spot; it neither leaves nor deletes anything stored).
  const cancelTo = cancelDestinationOf({ navigateBack: buttonConfig?.secondary?.navigateBack, navigateTo: buttonConfig?.secondary?.navigateTo })
  // `secondary.closesDialog`: in a Modal the secondary is a Cancel that closes it (the same dismiss role, and the same Cancel text as the
  // drawer's). Outside a Modal the flag says nothing and the button resets as it does.
  const { insideModal } = useModalContext()
  const { insideDrawer } = useDrawerContext()
  const closesDialog = Boolean(buttonConfig?.secondary?.closesDialog) && insideModal
  const dismisses = cancelTo !== null || closesDialog
  let onDismiss: (() => void) | undefined
  if (closesDialog) {
    onDismiss = () => { closeModal() }
  } else if (cancelTo?.kind === 'back') {
    onDismiss = () => { void navigate(-1) }
  } else if (cancelTo) {
    onDismiss = () => { void navigate(carryScopeParams(cancelTo.path)) }
  }
  const primaryConfig = buttonConfig?.primary
  // Widgets of their own (a Button with its own action): the form does not submit for them.
  const extras = extraEndpoints.map((endpoint, index) => <WidgetRenderer key={`${form ?? 'form'}-extra-${index}`} widgetEndpoint={endpoint} />)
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
  const resetGreyed = nothingToReset && !dismisses
  const secondary = buttonConfig?.secondary?.hidden
    ? null
    : (
      <Button
        {...(dismisses ? dismissButtonProps : {})}
        disabled={disabled || resetGreyed}
        form={form}
        htmlType={dismisses ? 'button' : 'reset'}
        icon={buttonConfig?.secondary?.icon ? <FontAwesomeIcon icon={buttonConfig?.secondary?.icon as IconProp} /> : undefined}
        onClick={onDismiss ?? ((event) => {
          // A plain Reset on a changed form asks first (utils/leaveGuard.ts askToReset); an unchanged one just resets.
          const native = (event.currentTarget as HTMLButtonElement).form
          const reset = () => {
            native?.reset()
          }
          if (askToReset(insideDrawer ? 'drawer' : 'page', reset)) { event.preventDefault() }
        })}
        type='default'
      >
        {buttonConfig?.secondary?.label || t(closesDialog ? 'app.widgets.form.drawer-cancel' : 'app.widgets.form.reset')}
      </Button>
    )
  const secondaryNoted = secondary && resetGreyed ? <ReasonNote reason={t('app.widgets.form.reset-nothing')}>{secondary}</ReasonNote> : secondary
  const primaryButton = (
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
  const primary = submitDisabled ? <ReasonNote reason={submitDisabledReason} retry={submitRetry}>{primaryButton}</ReasonNote> : primaryButton

  if (primaryConfig?.block) {
    return <div className={styles.actionColumn}>{attention}{draft}{extras}{secondaryActions}{secondaryNoted}{primary}</div>
  }
  return (
    <div className={styles.actionRow}>
      <div className={styles.actionLeft}>
        {draft}
        {attention}
      </div>
      <Space>
        {extras}
        {secondaryActions}
        {secondaryNoted}
        {primary}
      </Space>
    </div>
  )
}
