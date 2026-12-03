/**
 * The page lint has two readings of one problem, because the Node builder-gate imports pageLint.ts and cannot
 * carry the portal's i18n: its own English (`pageProblemEnglish`, what the gate and the agent read) and the
 * catalog's (`pageProblemDiagnostic`, what the portal says in the viewer's language). They are the same words.
 * This holds them to each other for every code, so neither can drift.
 */
import { describe, expect, it } from 'vitest'

import { renderDiagnostic, renderEnglish } from '../../pages/ControllerBuilder/diagnostic'

import { type PageProblem, type PageProblemCode, pageProblemEnglish } from './pageLint'
import { pageProblemDiagnostic } from './pageLintDiagnostics'

const AT = 'widgets[2] (Flex/page-root)'

const CASES: Record<PageProblemCode, PageProblem> = {
  'api-version': { code: 'api-version', params: { at: AT, expected: 'widgets.templates.krateo.io/v1beta1' } },
  duplicate: { code: 'duplicate', params: { at: AT, key: 'flexes/page-root' } },
  name: { code: 'name', params: { at: AT } },
  'no-root': { code: 'no-root', params: {} },
  'no-schema': { code: 'no-schema', params: { at: AT, kind: 'Flex' } },
  'schema-error': { code: 'schema-error', params: { at: AT, message: 'must be array', path: '/spec/items' } },
  'spec-required': { code: 'spec-required', params: { at: AT } },
  'unknown-kind': { code: 'unknown-kind', params: { at: AT } },
}

describe('a page problem reads the same in the gate and in the portal', () => {
  it.each(Object.keys(CASES) as PageProblemCode[])('%s', (code) => {
    const problem = CASES[code]
    expect(renderEnglish(pageProblemDiagnostic(problem))).toBe(pageProblemEnglish(problem))
    expect(renderDiagnostic(pageProblemDiagnostic(problem))).toBe(pageProblemEnglish(problem))
  })

  it('the English is the sentence the lint always produced', () => {
    expect(pageProblemEnglish(CASES['unknown-kind'])).toBe('widgets[2] (Flex/page-root): unknown kind — not a registered widget kind or RESTAction')
    expect(pageProblemEnglish(CASES['no-root'])).toBe('no page-<slug> root Flex (the page entry) in the draft set — author the root Flex named page-<slug> listing the children')
  })
})
