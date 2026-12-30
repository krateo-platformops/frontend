import type { JSONSchema4 } from 'json-schema'
import { useMemo } from 'react'

import type { SecretPath } from '../../utils/secretFields'

import { buildChanges, type ChangeModel } from './changeModel'
import type { FieldLabelRegistry } from './fieldLabels'
import type { OptionRegistry } from './fieldOptions'

interface Input {
  /** bumps when a composed field registers its label, so the memo recomputes (see createFieldLabelRegistry) */
  fieldLabelsVersion: number
  fieldLabels: FieldLabelRegistry
  /** `unsavedChangesBar` or `submitDisabledWhenPristine` is set and the form is not in a drawer (whose footer counts its own) */
  enabled: boolean
  hide: readonly string[] | undefined
  /** what the form opened with */
  initial: Record<string, unknown>
  optionLabels: OptionRegistry
  schema: JSONSchema4 | undefined
  secretPaths: readonly SecretPath[]
  /** the live values of the registered fields; the initial ones stand in for a field not yet registered */
  values: Record<string, unknown> | undefined
}

/** What differs from what the form opened with (changeModel.ts), for the bar of unsaved changes and the primary button; null while it is off. */
export const useUnsavedChanges = ({ enabled, fieldLabels, fieldLabelsVersion, hide, initial, optionLabels, schema, secretPaths, values }: Input): ChangeModel | null =>
  useMemo(
    () => (enabled ? buildChanges({ fieldLabels, hide, initial, optionLabels, schema, secretPaths, values: { ...initial, ...values } }) : null),
    [enabled, fieldLabels, fieldLabelsVersion, hide, initial, optionLabels, schema, secretPaths, values],
  )
