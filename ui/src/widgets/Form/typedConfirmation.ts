import { get } from 'lodash'

import { t } from '../../i18n'

/**
 * `typedConfirmation` of widgetData: a destructive submit the person confirms by typing a name. The
 * named string field must hold exactly `text` (as typed: case and spaces count) before the primary
 * button enables; the field's help names what to type and which button it enables.
 */
export interface TypedConfirmation { name?: string; text?: string }

const active = (confirmation: TypedConfirmation | undefined): confirmation is Required<TypedConfirmation> => !!confirmation?.name && !!confirmation.text

/** Whether the submit must stay disabled for the form's current values. */
export const typedBlocked = (confirmation: TypedConfirmation | undefined, values: unknown): boolean =>
  active(confirmation) && get(values, confirmation.name) !== confirmation.text

/** The `fieldHelp` list with the typed confirmation's hint under its field (replacing the author's own help there). */
export const withTypedHelp = <Entry extends { name: string }>(help: Entry[] | undefined, confirmation: TypedConfirmation | undefined, action: string): Array<Entry | { name: string; text: string }> => {
  if (!active(confirmation)) { return help ?? [] }
  return [...(help ?? []).filter((entry) => entry.name !== confirmation.name), { name: confirmation.name, text: t('app.widgets.form.typed-confirmation-hint', { action, text: confirmation.text }) }]
}

/** Whether the confirmation is set, which styles the primary button as danger. */
export const isTypedConfirmation = (confirmation: TypedConfirmation | undefined): boolean => active(confirmation)
