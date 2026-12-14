/**
 * The typed-name gate of a confirmation (`confirmation.typeToConfirm`): the OK button waits until the person
 * has typed the name. The state lives outside the dialog because the dialog is re-rendered from props (the
 * step-up flow rebuilds it between "Verify" and "Confirm"): what was typed must survive that, and the OK
 * button's `disabled` is a prop, so a change in the input asks the host to rebuild them (`refresh`).
 */
import type { RestActionConfirmation } from '../types/Widget'

export interface TypedName {
  /** The text that must be typed, already filled from the row. */
  readonly expected: string
  /** What the person has typed so far. */
  value: string
  /** Set by the host: rebuild the dialog's props so the OK button follows `matched`. */
  refresh?: () => void
}

export const createTypedName = (expected: string): TypedName => ({ expected: expected.trim(), value: '' })

/** Exactly the name, capitals included; spaces around it are ignored. */
export const typedNameMatches = (typed: TypedName): boolean => typed.expected !== '' && typed.value.trim() === typed.expected

/** The gate a confirmation asks for, or undefined when it asks for none. An empty name is kept (expected `''`): the caller must refuse it. */
export const typedNameOf = (confirmation: RestActionConfirmation | undefined): TypedName | undefined =>
  (confirmation?.typeToConfirm ? createTypedName(confirmation.typeToConfirm.value ?? '') : undefined)
