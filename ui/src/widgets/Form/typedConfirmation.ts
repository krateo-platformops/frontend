/**
 * `typedConfirmation` of widgetData: a destructive submit the person confirms by typing a name.
 * The Form draws its own input for it; what is typed is component state, never a form value, so it
 * is not submitted, drafted or reviewed. The primary button stays disabled until the typed text is
 * exactly `text` (as typed: case and spaces count).
 */
export interface TypedConfirmation {
  prompt?: string
  promptKey?: string
  text?: string
  /** it applies only while the form's `field` holds `equals` (as text); absent, it always applies */
  when?: { equals: string; field: string }
}

/** The confirmation as it stands for these form values: itself while its `when` holds (or has none), else none. */
export const confirmationFor = (confirmation: TypedConfirmation | undefined, values: Record<string, unknown> | undefined): TypedConfirmation | undefined => {
  const { when } = confirmation ?? {}
  if (!when) { return confirmation }
  const held = values?.[when.field]
  return (typeof held === 'string' || typeof held === 'number' || typeof held === 'boolean') && String(held) === when.equals ? confirmation : undefined
}

const active = (confirmation: TypedConfirmation | undefined): confirmation is TypedConfirmation & { text: string } => !!confirmation?.text

/** Whether the submit must stay disabled for what has been typed. */
export const typedBlocked = (confirmation: TypedConfirmation | undefined, typed: string): boolean => active(confirmation) && typed !== confirmation.text

/** Whether the confirmation is set, which styles the primary button as danger. */
export const isTypedConfirmation = (confirmation: TypedConfirmation | undefined): boolean => active(confirmation)

/** How many characters are left when the typed text is a strict start of `text`; undefined otherwise (nothing typed, a mismatch, or a match). */
export const charactersLeft = (text: string, typed: string): number | undefined =>
  (typed.length > 0 && typed.length < text.length && text.startsWith(typed) ? text.length - typed.length : undefined)
