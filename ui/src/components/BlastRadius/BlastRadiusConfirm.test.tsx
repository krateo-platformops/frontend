// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'

import { ThemeModeProvider } from '../../context/ThemeModeContext'
import type { BlastRadius, BlastRadiusSet, BlastRadiusSetOp } from '../../hooks/blastRadius.types'

import BlastRadiusConfirm from './BlastRadiusConfirm'

const op = (resource: string): BlastRadiusSetOp => ({
  gvr: { group: 'example.krateo.io', resource, version: 'v1' },
  irreversible: false,
  namespace: 'demo',
  verb: 'POST',
})

const set = (ops: BlastRadiusSetOp[]): BlastRadiusSet => ({ count: ops.length, kind: 'set', ops })

const renderConfirm = (radius: BlastRadius | BlastRadiusSet) => render(
  <ThemeModeProvider>
    <BlastRadiusConfirm radius={radius} />
  </ThemeModeProvider>
)

/** Counts in the set confirm agree with their noun — "1 object", never "1 objects". */
describe('BlastRadiusConfirm count copy', () => {
  afterEach(cleanup)

  it('says "apply 1 object" for a single-op set', () => {
    renderConfirm(set([op('widgets')]))
    expect(screen.getByText('apply 1 object, in order')).toBeTruthy()
  })

  it('says "apply 2 objects" for a two-op set', () => {
    renderConfirm(set([op('widgets'), op('widgets')]))
    expect(screen.getByText('apply 2 objects, in order')).toBeTruthy()
  })

  it('agrees branch / file / change request counts on a git publish set', () => {
    renderConfirm(set([op('gitrefs'), op('repocontents'), op('pullrequests')]))
    expect(screen.getByText(/^1 branch · 1 file · 1 change request · /)).toBeTruthy()
  })

  it('pluralises every git publish count above one', () => {
    renderConfirm(set([op('gitrefs'), op('gitrefs'), op('repocontents'), op('repocontents'), op('pullrequests'), op('pullrequests')]))
    expect(screen.getByText(/^2 branches · 2 files · 2 change requests · /)).toBeTruthy()
  })
})

describe('BlastRadiusConfirm — a single write', () => {
  afterEach(cleanup)

  const patch: BlastRadius = {
    cluster: 'local',
    count: 1,
    diff: { after: { spec: {} }, kind: 'update' },
    gvr: { group: 'composition.krateo.io', resource: 'webapps', version: 'v1-4-2' },
    name: 'billing-api',
    namespace: 'team-beta',
    verb: 'PATCH',
  }

  it('leads with what happens, in the person\'s words, not the HTTP verb or the resource', () => {
    renderConfirm(patch)
    expect(screen.getByText('Update billing-api in team-beta')).toBeTruthy()
    expect(screen.queryByText('PATCH')).toBeNull()
  })

  it('folds the resource, cluster and object count under a closed "Technical details"', () => {
    const { container } = renderConfirm(patch)
    const details = container.querySelector('details')!
    expect(details.hasAttribute('open')).toBe(false)
    expect(details.textContent).toContain('webapps.composition.krateo.io/v1-4-2')
    expect(screen.getByText('Technical details')).toBeTruthy()
  })
})
