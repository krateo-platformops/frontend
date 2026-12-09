/**
 * The "Additional verification required" dialog, as pure props (the pattern of hooks/confirmModalProps.ts).
 *
 * It asks BEFORE anything is sent, and says nothing has been done yet. Cancel returns to the page;
 * "Continue to verification" is the only way into the trip to the sign-in provider.
 */
import type { ModalFuncProps } from 'antd/es/modal/interface'

import { dismissButtonProps } from '../components/DismissButton'
import { t } from '../i18n'
import { LAYER } from '../theme/layers'

import { clockTime } from './stepUpCredential'

/** What the gated action is called in the dialog's sentence when the list gave no label. */
export const defaultActionLabel = (): string => t('app.stepup.prompt.action-default')

const contentOf = ({ action, applied, expiredAt, locale }: { action: string; applied?: number; expiredAt?: number; locale?: string }): string => {
  // Part of a write set was already written: that is said instead, because "nothing has been sent" would be untrue.
  if (applied !== undefined && applied > 0) { return t('app.stepup.prompt.description-partial', { action, applied }) }
  return expiredAt === undefined
    ? t('app.stepup.prompt.description', { action })
    : t('app.stepup.prompt.description-expired', { action, time: clockTime(expiredAt, locale) })
}

export const buildStepUpPromptProps = (
  { applied, expiredAt, label, locale }: { applied?: number; expiredAt?: number; label?: string; locale?: string },
  onOk: () => void,
  onCancel: () => void,
): ModalFuncProps => {
  const action = label && label !== '' ? label : defaultActionLabel()
  return {
    cancelButtonProps: dismissButtonProps,
    cancelText: t('app.common.action.cancel'),
    content: contentOf({ action, applied, expiredAt, locale }),
    okText: t('app.stepup.prompt.continue'),
    onCancel,
    onOk,
    title: t('app.stepup.prompt.title'),
    zIndex: LAYER.CONFIRM,
  }
}
