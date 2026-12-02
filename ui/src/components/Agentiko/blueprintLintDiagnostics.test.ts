/**
 * The Blueprint chart lint as data. Its sentences are asserted, in English, by blueprintDraft.test.ts and
 * the Blueprint Builder's suites; this holds what they cannot reach — the catch-all for a descriptor the
 * kernel throws on, which no input produces — against the sentence it replaced, and checks the lint's
 * English view is its diagnostics rendered.
 */
import { describe, expect, it } from 'vitest'

import { ARCHITECTURE_TEMPLATE_PATH } from '../../pages/BlueprintBuilder/architecture'
import { diag, renderEnglish, renderEnglishAll } from '../../pages/ControllerBuilder/diagnostic'

import { lintBlueprintDiagnostics, lintBlueprintDraft } from './blueprintDraft'

describe('the Blueprint chart lint, as data', () => {
  it('a descriptor the kernel throws on is named with the reason, as it was', () => {
    expect(renderEnglish(diag('blueprint.lint.descriptor-unread', { file: ARCHITECTURE_TEMPLATE_PATH, message: 'boom' })))
      .toBe(`${ARCHITECTURE_TEMPLATE_PATH} could not be read — boom`)
  })

  it('lintBlueprintDraft is the English view of lintBlueprintDiagnostics', () => {
    const files = { 'templates/a.yaml': 'kind: ConfigMap\n' }
    const diagnostics = lintBlueprintDiagnostics(files, 'blueprint')
    expect(diagnostics.map((entry) => entry.code)).toEqual(['blueprint.lint.chart-missing', 'blueprint.lint.schema-missing'])
    expect(lintBlueprintDraft(files, 'blueprint')).toEqual(renderEnglishAll(diagnostics))
    expect(lintBlueprintDraft(files, 'blueprint')[0]).toBe('Chart.yaml is missing — without it this is not a chart, and the publish gate reads the draft as a portal PAGE and refuses it for the wrong reason.')
  })
})
