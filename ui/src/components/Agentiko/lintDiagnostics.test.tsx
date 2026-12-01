// @vitest-environment jsdom
/**
 * The held draft's lint as data: the Controller Builder's lines are diagnostics (the alert can say them in
 * the viewer's language), every other builder's are carried whole as `verbatim` until it is structured too,
 * and the string readers (the agent, the publish gate) get the same English lines they always did.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { planPlaceGroup } from '../../pages/ControllerBuilder/controllerChart'
import { startController } from '../../pages/ControllerBuilder/controllerStart'
import { renderEnglishAll } from '../../pages/ControllerBuilder/diagnostic'

import { DraftProblemsAlert } from './DraftProblemsAlert'
import { lintHeldDiagnostics, lintHeldDraft } from './proposedChart'
import { heldDraftDetail } from './useDraftFileBuses'

const PETSTORE = readFileSync(join(__dirname, '..', '..', 'pages', 'ControllerBuilder', '__fixtures__', 'petstore-v3.openapi.json'), 'utf8')

/** A controller with the findby conflict left unsettled — the lint names it. */
const conflicted = (): Record<string, string> => {
  const started = startController({ apiGroup: 'petstore.example.io', baseUrl: 'https://petstore3.swagger.io/api/v3', name: 'petstore', paths: null, spec: PETSTORE })
  if (!started.ok) { throw new Error('start refused') }
  const placed = planPlaceGroup(started.files, 'pet')
  if (!placed.ok) { throw new Error('place refused') }
  return { ...started.files, ...placed.add }
}

afterEach(cleanup)

describe('the held draft lint, as data', () => {
  it('a controller names its unsettled conflict by CODE, and the English view is those diagnostics rendered', () => {
    const files = conflicted()
    const diagnostics = lintHeldDiagnostics(files, 'controller')
    expect(diagnostics.some((entry) => entry.code === 'lint.conflict')).toBe(true)
    expect(lintHeldDraft(files, 'controller')).toEqual(renderEnglishAll(diagnostics))
    expect(lintHeldDraft(files, 'controller').some((line) => line.includes('choose one in the inspector'))).toBe(true)
  })

  it('the broadcast carries the diagnostics only when there is something to say', () => {
    const files = conflicted()
    const dirty = heldDraftDetail({ files, kind: 'controller' } as Parameters<typeof heldDraftDetail>[0])
    expect(dirty.problemDiagnostics?.length).toBe(dirty.problems?.length)
    expect(heldDraftDetail(null)).toEqual({ files: {}, kind: null, problems: [] })
  })

  it('the alert says the diagnostics, and falls back to the English lines for a lint that is not structured', () => {
    const files = conflicted()
    const dirty = heldDraftDetail({ files, kind: 'controller' } as Parameters<typeof heldDraftDetail>[0])
    render(<DraftProblemsAlert diagnostics={dirty.problemDiagnostics} problems={dirty.problems} />)
    expect(screen.getAllByRole('listitem').map((item) => item.textContent)).toEqual(dirty.problems)
    cleanup()
    render(<DraftProblemsAlert problems={['a line from a builder that is not structured yet']} />)
    expect(screen.getByText('a line from a builder that is not structured yet')).toBeTruthy()
  })
})
