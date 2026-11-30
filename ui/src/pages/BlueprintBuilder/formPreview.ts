/**
 * Why the inspector cannot preview the create form, when it cannot. Pure.
 *
 * `buildFormPreviewModel` answers null for three different reasons — no schema, a schema that is
 * not JSON, a schema with no properties — and "no form" on its own reads as a bug. Each reason
 * says what to do: the first blocks publishing (the lint says so too), the second is a typo to fix,
 * the third is simply a chart nobody has placed a field in yet (mockup screen 3).
 */
import { VALUES_SCHEMA_PATH, buildFormPreviewModel } from '../../components/Agentiko/blueprintDraft'
import { t } from '../../i18n'

/** Why the create form cannot be previewed, or null when it can. */
export const formPreviewGap = (schemaText: string | undefined): string | null => {
  if (schemaText === undefined) {
    return t('app.blueprint.form-preview.missing', { path: VALUES_SCHEMA_PATH })
  }
  if (buildFormPreviewModel(schemaText)) {
    return null
  }
  try {
    JSON.parse(schemaText)
  } catch {
    return t('app.blueprint.form-preview.invalid', { path: VALUES_SCHEMA_PATH })
  }
  return t('app.blueprint.form-preview.empty', { path: VALUES_SCHEMA_PATH })
}
