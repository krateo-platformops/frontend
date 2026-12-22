import { afterEach, describe, expect, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

import { buildNavModel, type InlineNavItem } from './navModel'
import { forgetReportedPathClaims, pathClaimMessage, reportPathClaims } from './reportPathClaims'

/** A page root generated once per tenant namespace: the same name and the same path in each, a ref id that names the namespace too. */
const copy = (namespace: string, extra: Partial<InlineNavItem> = {}): InlineNavItem => ({
  label: 'Costs',
  namespace,
  order: 40,
  page: 'costs',
  path: '/costs',
  resourceRefId: `${namespace}/page-costs`,
  ...extra,
})

const refsFor = (...ids: string[]): ResourcesRefs => ({
  items: ids.map((id) => ({ allowed: true, id, path: `/call?name=${id}`, payload: {}, verb: 'GET' as const })),
})

const copies = [copy('tenant-b'), copy('tenant-a'), copy('tenant-c')]
const everyRef = refsFor('tenant-a/page-costs', 'tenant-b/page-costs', 'tenant-c/page-costs')

/** The control: what the model did before, and what a first-seen rule does: the winner is whichever the list names first. */
const firstInInputOrder = (items: InlineNavItem[]) => items.find((item) => item.path === '/costs')?.resourceRefId

describe('one path claimed by several pages (a page root generated per tenant namespace)', () => {
  it('draws one entry and registers one route, not one of each per namespace', () => {
    const { entries, routes } = buildNavModel(copies, everyRef, 'krateo-system')
    expect(entries.map((entry) => entry.key)).toEqual(['/costs'])
    expect(routes.map((route) => route.path)).toEqual(['/costs'])
  })

  it('opens the same page whatever order the pages arrive in: lowest namespace at equal order', () => {
    const forward = buildNavModel(copies, everyRef, 'krateo-system')
    const backward = buildNavModel([...copies].reverse(), everyRef, 'krateo-system')
    expect(forward.routes[0].resourceRefId).toBe('tenant-a/page-costs')
    expect(backward.routes[0].resourceRefId).toBe('tenant-a/page-costs')
    expect(forward.routes[0].endpoint).toBe('/call?name=tenant-a/page-costs')
  })

  it('control: a first-listed rule would have opened a different page for each order, so the check above can tell', () => {
    expect(firstInInputOrder(copies)).not.toBe(firstInInputOrder([...copies].reverse()))
  })

  it('a lower order beats a lower namespace', () => {
    const { routes } = buildNavModel([copy('tenant-a', { order: 50 }), copy('tenant-z', { order: 10 })], refsFor('tenant-a/page-costs', 'tenant-z/page-costs'))
    expect(routes[0].resourceRefId).toBe('tenant-z/page-costs')
  })

  it('a page the viewer may open beats one they may not, even when it sorts later', () => {
    // tenant-a's copy was denied (its ref is absent) while another copy was answered: evaluation happened.
    const { entries, routes } = buildNavModel(copies, refsFor('tenant-b/page-costs', 'tenant-c/page-costs'), 'krateo-system', ['tenant-a/page-costs'])
    expect(routes.map((route) => route.resourceRefId)).toEqual(['tenant-b/page-costs'])
    expect(entries.map((entry) => entry.key)).toEqual(['/costs'])
  })

  it('a copy that lost the path to one the viewer may open is no refusal', () => {
    const { denied } = buildNavModel(copies, refsFor('tenant-b/page-costs'), 'krateo-system', ['tenant-a/page-costs', 'tenant-c/page-costs'])
    expect(denied).toEqual([])
  })

  it('when every copy is refused the path is still refused once, not three times', () => {
    const { denied, entries } = buildNavModel(copies, refsFor('other'), 'krateo-system', ['tenant-a/page-costs', 'tenant-b/page-costs', 'tenant-c/page-costs'])
    expect(entries).toEqual([])
    expect(denied).toEqual([{ path: '/costs', title: 'Costs' }])
  })

  it('names the path and every claimant, the one that opens first', () => {
    const { claims } = buildNavModel(copies, everyRef, 'krateo-system')
    expect(claims).toEqual([{ claimants: ['tenant-a/page-costs', 'tenant-b/page-costs', 'tenant-c/page-costs'], path: '/costs' }])
    expect(pathClaimMessage(claims[0])).toBe(
      'Menu: the path /costs is claimed by 3 pages (tenant-a/page-costs, tenant-b/page-costs, tenant-c/page-costs). '
      + 'tenant-a/page-costs opens; tenant-b/page-costs, tenant-c/page-costs do not. Give each page its own nav-path, or remove the copies.',
    )
  })

  it('says nothing when no path is claimed twice (control for the claims above)', () => {
    const { claims } = buildNavModel([copy('tenant-a'), copy('tenant-a', { label: 'Other', page: 'other', path: '/other', resourceRefId: 'tenant-a/page-other' })], refsFor('tenant-a/page-costs', 'tenant-a/page-other'))
    expect(claims).toEqual([])
  })

  it('a link-only entry and a route-only root may share a path: neither contests the other', () => {
    const { claims, entries, routes } = buildNavModel(
      [{ label: 'Desk', linkOnly: true, path: '/desk' }, { namespace: 'ns', page: 'desk', path: '/desk', resourceRefId: 'ns/page-desk' }],
      refsFor('ns/page-desk'),
    )
    expect(claims).toEqual([])
    expect(entries.map((entry) => entry.key)).toEqual(['/desk'])
    expect(routes.map((route) => route.path)).toEqual(['/desk'])
  })

  it('refs that share a name across namespaces resolve each to its own page by id', () => {
    const { routes } = buildNavModel(
      [copy('tenant-a', { path: '/costs/a' }), copy('tenant-b', { path: '/costs/b' })],
      { items: [
        { allowed: true, id: 'tenant-a/page-costs', path: '/call?ns=a', payload: {}, verb: 'GET' },
        { allowed: true, id: 'tenant-b/page-costs', path: '/call?ns=b', payload: {}, verb: 'GET' },
      ] },
    )
    expect(routes.map((route) => [route.path, route.endpoint])).toEqual([['/costs/a', '/call?ns=a'], ['/costs/b', '/call?ns=b']])
  })
})

describe('reportPathClaims', () => {
  afterEach(() => { forgetReportedPathClaims(); vi.restoreAllMocks() })

  it('writes one warning per contested path, and nothing again on a re-render', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    const { claims } = buildNavModel(copies, everyRef)
    reportPathClaims(claims)
    reportPathClaims(claims)
    expect(warn).toHaveBeenCalledTimes(1)
    expect(warn.mock.calls[0][0]).toContain('/costs')
    expect(warn.mock.calls[0][0]).toContain('tenant-b/page-costs')
  })

  it('writes nothing for a menu with no contested path (control)', () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => undefined)
    reportPathClaims(buildNavModel([copy('tenant-a')], refsFor('tenant-a/page-costs')).claims)
    expect(warn).not.toHaveBeenCalled()
  })
})

describe('an entry a replacement makes redundant (supersededBy)', () => {
  const page = (path: string, extra: Partial<InlineNavItem> = {}): InlineNavItem => ({ label: path.slice(1), order: 10, path, ...extra })
  const keys = (items: InlineNavItem[]) => buildNavModel(items, { items: [] }, 'krateo-system').entries.map((entry) => entry.key)

  it('is left out when the sidebar draws the replacement, and its route stays', () => {
    const model = buildNavModel([page('/old', { supersededBy: '/new' }), page('/new', { order: 20 })], { items: [] })
    expect(model.entries.map((entry) => entry.key)).toEqual(['/new'])
    expect(model.routes.map((route) => route.path)).toEqual(['/old', '/new'])
  })

  it('control: the same pages without the annotation are both drawn', () => {
    expect(keys([page('/old'), page('/new', { order: 20 })])).toEqual(['/old', '/new'])
  })

  it('stays when the replacement is not in the sidebar at all', () => {
    expect(keys([page('/old', { supersededBy: '/nowhere' })])).toEqual(['/old'])
  })

  it('stays when the replacement is a route with no label (a hidden page is no replacement)', () => {
    expect(keys([page('/old', { supersededBy: '/quiet' }), { path: '/quiet' }])).toEqual(['/old'])
  })

  it('stays when the viewer is refused the replacement: never hidden without a replacement', () => {
    const refs: ResourcesRefs = refsFor('ns/old')
    const items: InlineNavItem[] = [
      page('/old', { resourceRefId: 'ns/old', supersededBy: '/new' }),
      page('/new', { order: 20, resourceRefId: 'ns/new' }),
    ]
    const { entries } = buildNavModel(items, refs, 'krateo-system', ['ns/new'])
    expect(entries.map((entry) => entry.key)).toEqual(['/old'])
    // and with the replacement allowed, the old one goes
    expect(buildNavModel(items, refsFor('ns/old', 'ns/new'), 'krateo-system', []).entries.map((entry) => entry.key)).toEqual(['/new'])
  })

  it('stays when it names itself', () => {
    expect(keys([page('/self', { supersededBy: '/self' })])).toEqual(['/self'])
  })

  it('stays in a circle, both entries', () => {
    expect(keys([page('/a', { supersededBy: '/b' }), page('/b', { order: 20, supersededBy: '/a' })])).toEqual(['/a', '/b'])
  })

  it('an entry that leads into a circle goes, the circle stays', () => {
    expect(keys([page('/a', { supersededBy: '/b' }), page('/b', { order: 20, supersededBy: '/c' }), page('/c', { order: 30, supersededBy: '/b' }), page('/entry', { order: 40, supersededBy: '/b' })]))
      .toEqual(['/b', '/c'])
  })

  it('a chain leaves only its end: A names B, B names C', () => {
    expect(keys([page('/a', { supersededBy: '/b' }), page('/b', { order: 20, supersededBy: '/c' }), page('/c', { order: 30 })])).toEqual(['/c'])
  })

  it('a chain whose end is not drawn leaves the last page that is', () => {
    expect(keys([page('/a', { supersededBy: '/b' }), page('/b', { order: 20, supersededBy: '/gone' })])).toEqual(['/b'])
  })
})

describe('a page description', () => {
  it('rides on the route, for the palette; an item with none leaves the route as it was', () => {
    const { routes } = buildNavModel([{ description: 'What it is.', label: 'A', path: '/a' }, { label: 'B', path: '/b' }], { items: [] })
    expect(routes[0].description).toBe('What it is.')
    expect('description' in routes[1]).toBe(false)
  })
})
