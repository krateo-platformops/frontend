import type { RestActionConfirmation } from '../../types/Widget'

/** The element that says why OK is locked: the button points at it for a screen reader. */
export const OK_REASON_ID = 'action-confirmation-ok-reason'

/** Why OK is locked: the confirmation's `okDisabledReason`, trimmed. Empty or absent: OK is usable. */
export const okReasonOf = (confirmation: RestActionConfirmation | undefined): string => (confirmation?.okDisabledReason ?? '').trim()

/**
 * The reason to draw as a line of its own, or '' when the same sentence already stands in the window (the message, the alert or the note):
 * it is said once. The button still carries it as its tooltip.
 */
export const okReasonLine = (confirmation: RestActionConfirmation | undefined): string => {
  const reason = okReasonOf(confirmation)
  if (!reason) { return '' }
  const standing = [confirmation?.message, confirmation?.alert?.message, confirmation?.note].map((text) => (text ?? '').trim())

  return standing.includes(reason) ? '' : reason
}
