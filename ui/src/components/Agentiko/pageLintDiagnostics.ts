/**
 * The page lint's problems, said in the viewer's language.
 *
 * pageLint.ts is pure data plus an English reading, because the Node builder-gate imports it and carries
 * none of the portal's i18n. The portal's reading is here: each problem is the diagnostic of the same
 * code, so the catalog can translate it. pageLintDiagnostics.test.ts holds the two English readings to
 * each other, code by code.
 */
import { type Diagnostic, diag } from '../../pages/ControllerBuilder/diagnostic'

import { type PageProblem, RESTACTION_KIND } from './pageLint'

export const pageProblemDiagnostic = ({ code, params }: PageProblem): Diagnostic => {
  switch (code) {
    case 'unknown-kind': return diag('page.lint.unknown-kind', { ...params, restAction: RESTACTION_KIND })
    case 'name': return diag('page.lint.name', params)
    case 'api-version': return diag('page.lint.api-version', params)
    case 'spec-required': return diag('page.lint.spec-required', params)
    case 'no-schema': return diag('page.lint.no-schema', params)
    case 'schema-error': return diag('page.lint.schema-error', params)
    case 'duplicate': return diag('page.lint.duplicate', params)
    case 'no-root': return diag('page.lint.no-root')
  }
}
