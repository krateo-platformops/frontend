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

describe('BlastRadiusConfirm — the diff of an update', () => {
  afterEach(cleanup)

  const base: BlastRadius = {
    cluster: 'local',
    count: 1,
    diff: { kind: 'update' },
    gvr: { group: 'identity.krateo.io', resource: 'grants', version: 'v1alpha1' },
    name: 'g1',
    namespace: 'ns',
    verb: 'PATCH',
  }

  it('a PATCH with no current object labels its body as the change to send, never "After"', () => {
    renderConfirm({ ...base, diff: { change: { status: { phase: 'Approved' } }, kind: 'update' } })
    expect(screen.getByText('Change to send')).toBeTruthy()
    expect(screen.queryByText('After')).toBeNull()
    expect(screen.queryByText('Current')).toBeNull()
  })

  it('a PATCH with a current object and its merged result shows Current and After', () => {
    renderConfirm({ ...base, diff: { after: { status: { phase: 'Approved' } }, before: { status: { phase: 'Pending' } }, kind: 'update' } })
    expect(screen.getByText('Current')).toBeTruthy()
    expect(screen.getByText('After')).toBeTruthy()
    expect(screen.queryByText('Change to send')).toBeNull()
  })

  it('a current object and the change (a patch that is not a merge patch) shows Current and the change', () => {
    renderConfirm({ ...base, diff: { before: { status: { phase: 'Pending' } }, change: { status: { phase: 'Approved' } }, kind: 'update' } })
    expect(screen.getByText('Current')).toBeTruthy()
    expect(screen.getByText('Change to send')).toBeTruthy()
    expect(screen.queryByText('After')).toBeNull()
  })

  it('a PUT body is the whole object: After, as before', () => {
    renderConfirm({ ...base, diff: { after: { spec: { replicas: 3 } }, kind: 'update' }, verb: 'PUT' })
    expect(screen.getByText('After')).toBeTruthy()
  })
})

describe('BlastRadiusConfirm — a write with nothing to send', () => {
  afterEach(cleanup)

  it.each([
    ['an empty object', {}],
    ['an empty list', []],
    ['an empty string', ''],
    ['null', null],
    ['no payload at all', undefined],
  ])('draws no box under the object for %s, whatever the method', (_name, payloadPreview) => {
    const { container } = renderConfirm(set([
      { ...op('widgets'), name: 'one', payloadPreview, verb: 'DELETE' },
      { ...op('widgets'), name: 'two', payloadPreview, verb: 'POST' },
    ]))
    expect(container.textContent).toContain('one')
    expect(container.textContent).not.toContain('{}')
    expect(container.textContent).not.toContain('[]')
    expect(container.querySelectorAll('pre, code')).toHaveLength(0)
  })

  it('still draws the box when there is a body, and only under the write that has one', () => {
    const { container } = renderConfirm(set([
      { ...op('widgets'), name: 'one', payloadPreview: { spec: { size: 3 } }, verb: 'POST' },
      { ...op('widgets'), name: 'two', payloadPreview: {}, verb: 'DELETE' },
    ]))
    expect(container.textContent).toContain('size: 3')
    expect(container.textContent).not.toContain('{}')
  })
})
