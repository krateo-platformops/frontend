/**
 * What the person is told when a dialog that asks for their answer ended by silence (five minutes). It stays until closed
 * (the step-up notice host), because the dialog is gone and the form behind it may still be filled in.
 *
 * "Nothing was sent" is said only where the code guarantees it: a confirm or the verification dialog never sends by itself
 * (the person's click does), so its silence sent nothing. The "verification required" prompt (stepUpPrompt) comes AFTER a
 * write set was refused part-way: `applied` earlier ops were already written, and the notice says that instead.
 */
import { t } from '../i18n'

import { showStepUpNotice } from './stepUpNotice'

export interface TimeoutNoticeOptions {
  /** The action's name, when it is known (the list entry's label of the verification). */
  action?: string
  /** Earlier ops of a write set that were already written before the dialog was asked for (not rolled back). */
  applied?: number
}

/** `verify`: the verification dialog; `confirm`: the ordinary confirm and the "verification required" prompt. */
export const showTimeoutNotice = (kind: 'verify' | 'confirm', { action, applied }: TimeoutNoticeOptions = {}): void => {
  const title = kind === 'verify' ? t('app.stepup.timeout.verify-title') : t('app.stepup.timeout.confirm-title')
  const text = applied && applied > 0
    ? t('app.stepup.timeout.text-partial', { applied })
    : t('app.stepup.timeout.text', { action: action ?? '', named: action ? 'yes' : 'no' })
  showStepUpNotice({ kind: 'failed', text, title })
}
