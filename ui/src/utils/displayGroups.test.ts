import { describe, expect, it } from 'vitest'

import { displayGroups } from './displayGroups'

describe('displayGroups', () => {
  it('hides authn\'s markers and Kubernetes system: groups, keeps real ones in order', () => {
    expect(displayGroups(['admins', 'krateo:principal:human', 'tenants', 'krateo:loa:2', 'system:authenticated', 'devs']))
      .toEqual(['admins', 'tenants', 'devs'])
  })

  it('all markers gives nothing', () => {
    expect(displayGroups(['krateo:principal:human', 'krateo:loa:2'])).toEqual([])
    expect(displayGroups([])).toEqual([])
    expect(displayGroups(undefined)).toEqual([])
  })

  it('keeps a krateo: group that carries platform rights: only the marker families are hidden', () => {
    expect(displayGroups(['krateo:admins', 'krateo:principal:human'])).toEqual(['krateo:admins'])
  })

  it('does not hide a group that merely contains or resembles a marker', () => {
    expect(displayGroups(['my-krateo:loa:x', 'systemic', 'krateo:principals'])).toEqual(['my-krateo:loa:x', 'systemic', 'krateo:principals'])
  })

  it('does not change what it is given', () => {
    const stored = ['admins', 'krateo:principal:human']
    displayGroups(stored)
    expect(stored).toEqual(['admins', 'krateo:principal:human'])
  })
})
