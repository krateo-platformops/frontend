import { describe, expect, expectTypeOf, it, vi } from 'vitest'

import type { ResourcesRefs } from '../../types/Widget'

import type { Menu } from './Menu.type'
import { buildNavModel, type InlineNavItem, resolveContentEndpoint } from './navModel'

/**
 * Every field the nav model reads off an item is one the Menu's schema declares. The CRD refuses any other
 * (additionalProperties: false), and snowplow then refuses the WHOLE Menu: no sidebar and no routes.
 * `linkOnly` was read here and emitted by the portal's sidebar-nav for a month without being declared.
 */
type Undeclared = Exclude<keyof InlineNavItem, keyof NonNullable<Menu['spec']['widgetData']['items']>[number]>

const resourcesRefs: ResourcesRefs = {
  items: [
    { allowed: true, id: 'home-page', path: '/call?resource=flexes&name=home', payload: {}, verb: 'GET' },
    { allowed: true, id: 'settings-page', path: '/call?resource=flexes&name=settings', payload: {}, verb: 'GET' },
  ],
}

describe('Menu navModel', () => {
  it('reads no item field the Menu schema does not declare', () => {
    expectTypeOf<Undeclared>().toEqualTypeOf<never>()
  })

  it('builds entries + routes from inline items, sorted by order, resolving content endpoints', () => {
    const items = [
      { icon: 'fa-gear', label: 'Settings', order: 20, path: '/settings', resourceRefId: 'settings-page' },
      { icon: 'fa-home', label: 'Home', order: 10, path: '/home', resourceRefId: 'home-page' },
    ]
    const { entries, routes } = buildNavModel(items, resourcesRefs)

    expect(entries.map((entry) => entry.label)).toEqual(['Home', 'Settings'])
    expect(entries[0]).toEqual({ iconName: 'fa-home', key: '/home', label: 'Home' })
    expect(routes[0]).toEqual({ endpoint: '/call?resource=flexes&name=home', path: '/home', resourceRef: resourcesRefs.items[0], resourceRefId: 'home-page', title: 'Home' })
  })

  it('skips items missing a path (no path → neither route nor entry)', () => {
    const { entries, routes } = buildNavModel([{ label: 'Home', resourceRefId: 'home-page' }], resourcesRefs)
    expect(entries).toHaveLength(0)
    expect(routes).toHaveLength(0)
  })

  it('derives a flexes/page-<slug> endpoint when an item has no resourceRefId (convention)', () => {
    const { entries, routes } = buildNavModel([{ label: 'Marketplace', path: '/marketplace' }], { items: [] }, 'krateo-system')
    expect(entries.map((entry) => entry.label)).toEqual(['Marketplace'])
    expect(routes[0].endpoint).toBe('/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page-marketplace&namespace=krateo-system')
  })

  it('registers a route-only (label-less, templated) item with a page-<slug> endpoint and no sidebar entry', () => {
    const { entries, routes } = buildNavModel([{ page: 'composition-detail', path: '/compositions/{namespace}/{name}' }], { items: [] }, 'krateo-system')
    expect(entries).toHaveLength(0)
    expect(routes).toHaveLength(1)
    expect(routes[0]).toMatchObject({
      endpoint: '/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page-composition-detail&namespace=krateo-system',
      path: '/compositions/{namespace}/{name}',
      resourceRefId: '',
    })
  })

  it('prefers resourceRefId over the page-<slug> convention when both could apply', () => {
    const { routes } = buildNavModel([{ label: 'Home', path: '/home', resourceRefId: 'home-page' }], resourcesRefs, 'krateo-system')
    expect(routes[0].endpoint).toBe('/call?resource=flexes&name=home')
  })

  it('RBAC: hides a sidebar entry whose ref was dropped (allowed:false → WidgetRenderer removes it → absent), keeps present ones', () => {
    // WidgetRenderer pre-filters allowed:false refs OUT before the Menu sees them,
    // so a DENIED page is represented by its ref being ABSENT (not present-with-allowed:false).
    const rbacRefs: ResourcesRefs = {
      items: [
        { allowed: true, id: 'home-page', path: '/call?resource=flexes&name=home', payload: {}, verb: 'GET' },
        // 'settings-page' was allowed:false -> removed by WidgetRenderer -> absent here
      ],
    }
    const items = [
      { icon: 'fa-home', label: 'Home', order: 10, path: '/home', resourceRefId: 'home-page' },
      { icon: 'fa-gear', label: 'Settings', order: 20, path: '/settings', resourceRefId: 'settings-page' },
    ]
    const { entries, routes } = buildNavModel(items, rbacRefs)
    // denied 'Settings' (ref absent) is dropped from the sider; 'Home' (ref present) stays
    expect(entries.map((entry) => entry.label)).toEqual(['Home'])
    // routes are NOT RBAC-filtered — the deep-link still resolves (page /call 403s at the content layer)
    expect(routes.map((route) => route.path)).toEqual(['/home', '/settings'])
  })

  it('fail-open ONLY for no-resourceRefId (convention pages); a resourceRefId whose ref is absent (denied/removed) is HIDDEN', () => {
    const { entries } = buildNavModel(
      [
        // no resourceRefId → convention page → shown
        { label: 'Marketplace', order: 1, path: '/marketplace' },
        // ref absent → denied/removed → hidden
        { label: 'Ghost', order: 2, path: '/ghost', resourceRefId: 'missing' },
      ],
      { items: [] },
      'krateo-system',
      // A denied id proves evaluation HAPPENED, so an absent ref means denied. Without this the
      // empty-refs guard below would (correctly) read the whole input as "nothing was evaluated".
      ['some-denied-page'],
    )
    expect(entries.map((entry) => entry.label)).toEqual(['Marketplace'])
  })

  it('shows every entry when refs came back EMPTY and NOTHING was denied — nothing was evaluated', () => {
    // The failure this guards (frontend#295): snowplow returns no refs at all — an RBAC evaluation
    // error, a failed resolve, a nav RESTAction whose $roots resolved empty. Every item then
    // carries a resourceRefId that matches nothing, `some()` is false for all of them, and the
    // sidebar renders EMPTY for everyone, admins included. Hiding the entire product is never the
    // right reading of "we learned nothing".
    const spy = vi.spyOn(console, 'error').mockImplementation(() => undefined)
    const { entries } = buildNavModel(
      [
        { label: 'Home', order: 1, path: '/home', resourceRefId: 'home-page' },
        { label: 'Settings', order: 2, path: '/settings', resourceRefId: 'settings-page' },
      ],
      { items: [] },
      'krateo-system',
      [],
    )

    expect(entries.map((entry) => entry.label)).toEqual(['Home', 'Settings'])
    // and it must SAY so — the page survived, but something upstream produced nothing.
    expect(spy).toHaveBeenCalled()
    spy.mockRestore()
  })

  describe('a ref snowplow could not check (frontend#533): shown, never read as denied or allowed', () => {
    const items = ['a', 'b', 'c'].map((id, order) => ({ label: id, order, path: `/${id}`, resourceRefId: id }))
    const allowedRef = (id: string) => ({ allowed: true, id, path: `/call?name=${id}`, payload: {}, verb: 'GET' as const })
    const failure = { code: 424, message: 'The type flexes (widgets.templates.krateo.io/v1beta1) is not installed on this cluster.' }
    const build = (allowed: string[], denied: string[], failed: string[]) =>
      buildNavModel(items, { items: allowed.map(allowedRef) }, 'ns', denied, Object.fromEntries(failed.map((id) => [id, failure])))

    it('beside an answer: the failed entry stays, with its failure; the denied one stays hidden', () => {
      const { entries, unchecked } = build(['a'], ['c'], ['b'])
      expect(entries.map(({ failure: why, label }) => [label, why])).toEqual([['a', undefined], ['b', failure]])
      expect(unchecked).toBeUndefined()
    })

    it('keeps the refused page (its address and label) so opening it can say so; never the one that could not be checked', () => {
      const { denied } = build(['a'], ['c'], ['b'])
      expect(denied).toEqual([{ path: '/c', title: 'c' }])
    })

    it('beside denials only: a denial is a judgement, so only the failed entry shows, marked', () => {
      const { entries, unchecked } = build([], ['b', 'c'], ['a'])
      expect(entries.map(({ failure: why, label }) => [label, why])).toEqual([['a', failure]])
      expect(unchecked).toBeUndefined()
    })

    it('all failed: every entry plain, and one notice carries the failures', () => {
      const { entries, unchecked } = build([], [], ['a', 'b', 'c'])
      expect(entries.map(({ failure: why, label }) => [label, why])).toEqual([['a', undefined], ['b', undefined], ['c', undefined]])
      expect(unchecked).toEqual([failure, failure, failure])
    })

    it('no refs at all (frontend#295): every entry, and the notice, with no failure to name', () => {
      vi.spyOn(console, 'error').mockImplementation(() => undefined)
      expect(build([], [], []).unchecked).toEqual([])
    })

    it('a nav whose entries carry no ref has nothing to check: no notice', () => {
      expect(buildNavModel([{ label: 'Marketplace', path: '/marketplace' }], { items: [] }).unchecked).toBeUndefined()
    })

    it('opens its page at the address the item spells, since a failed ref carries no path', () => {
      const { routes } = buildNavModel([{ label: 'Reviews', namespace: 'krateo-reviews', page: 'reviews', path: '/reviews', resourceRefId: 'page-reviews' }], { items: [] }, 'krateo-system', ['x'], { 'page-reviews': failure })
      expect(routes[0].endpoint).toBe('/call?resource=flexes&apiVersion=widgets.templates.krateo.io/v1beta1&name=page-reviews&namespace=krateo-reviews')
    })
  })

  it('still HIDES a denied entry when some refs resolved — a partial deny is a real judgement', () => {
    // The guard must not weaken the case the gate exists for. Here evaluation plainly happened:
    // one ref survived, one was denied. The denied one stays hidden.
    const { entries } = buildNavModel(
      [
        { label: 'Home', order: 1, path: '/home', resourceRefId: 'home-page' },
        { label: 'Settings', order: 2, path: '/settings', resourceRefId: 'settings-page' },
      ],
      { items: [resourcesRefs.items[0]] },
      'krateo-system',
      ['settings-page'],
    )
    expect(entries.map((entry) => entry.label)).toEqual(['Home'])
  })

  it('hides a denied entry even when refs are empty, provided something was denied', () => {
    // Total denial is a legitimate outcome: a user permitted no pages at all sees no gated pages.
    // Distinguished from "nothing evaluated" purely by deniedRefIds being non-empty.
    const { entries } = buildNavModel(
      [
        { label: 'Marketplace', order: 1, path: '/marketplace' },
        { label: 'Home', order: 2, path: '/home', resourceRefId: 'home-page' },
      ],
      { items: [] },
      'krateo-system',
      ['home-page'],
    )
    expect(entries.map((entry) => entry.label)).toEqual(['Marketplace'])
  })
})

describe('resolveContentEndpoint — a page that lives in another namespace', () => {
  it('resolves the convention in the ITEM’s namespace when it declares one', () => {
    // Without this, the convention resolves every page in the single configured
    // FRONTEND_NAMESPACE — so a page shipped by another chart, or installed into another namespace,
    // is simply unreachable by a nav entry that has no resourceRefId.
    const endpoint = resolveContentEndpoint(
      { namespace: 'krateo-tenant', page: 'fleet-health', path: '/fleet-health' },
      { items: [] },
      'krateo-system',
    )

    expect(endpoint).toContain('namespace=krateo-tenant')
    expect(endpoint).toContain('name=page-fleet-health')
  })

  it('falls back to the configured namespace when the item declares none', () => {
    // Today's behaviour, unchanged — every existing item omits it.
    const endpoint = resolveContentEndpoint({ page: 'dashboard', path: '/dashboard' }, { items: [] }, 'krateo-system')

    expect(endpoint).toContain('namespace=krateo-system')
  })

  it('does NOT let the item namespace override an explicit resourceRefId path', () => {
    // Precedence is unchanged: a structured ref already carries its own namespace, resolved by
    // snowplow. The item namespace only feeds the convention fallback.
    const endpoint = resolveContentEndpoint(
      { namespace: 'ignored-ns', resourceRefId: 'dash' },
      { items: [{ id: 'dash', path: '/call?resource=flexes&namespace=real-ns&name=dashboard-flex' }] } as never,
      'krateo-system',
    )

    expect(endpoint).toContain('namespace=real-ns')
  })

  it('keeps an empty namespace rather than silently defaulting it', () => {
    // `??` not `||`: an empty string is a misconfigured item, and letting it 404 is more honest
    // than quietly resolving somewhere that happens to work. THAT is the guarantee here.
    const endpoint = resolveContentEndpoint({ namespace: '', page: 'x', path: '/x' }, { items: [] }, 'krateo-system')

    // The default must not be substituted — that is what "rather than silently defaulting it" means.
    expect(endpoint).not.toContain('krateo-system')
    // #528: an absent namespace is now OMITTED rather than sent as an empty `namespace=`.
    // This asserted the trailing `namespace=` before, which was pinning a URL detail snowplow
    // cannot distinguish: call.go reads `req.URL.Query().Get("namespace")` and branches on
    // `!= ""`, so a present-but-empty param and an omitted one are the SAME request to it.
    // Either way `flexes` is a namespaced GVR, the scope mapper says namespaced, and /call
    // fails closed with a 400 — so this item still 404s/400s as the comment above intends.
    expect(endpoint).not.toContain('namespace=')
  })

  // LINK-ONLY ENTRIES. The point of these is the PAIR: a link-only item and the templated root
  // that owns the page have to coexist, and the bug they prevent only appears when both are
  // present. Testing the flag alone would prove the filter was typed correctly and nothing else.

  it('link-only: contributes a sidebar entry and NO route', () => {
    const { entries, routes } = buildNavModel(
      [{ label: 'Service desk', linkOnly: true, path: '/service-desk/tenant-acme' }],
      { items: [] },
      'krateo-system',
    )
    expect(entries).toEqual([{ iconName: undefined, key: '/service-desk/tenant-acme', label: 'Service desk' }])
    expect(routes).toHaveLength(0)
  })

  it('link-only + templated root: the ONLY registered route is the templated one, so the param survives', () => {
    // The CMP shape. If the link-only item registered its concrete path, react-router would rank
    // that static segment above `/service-desk/:namespace`, content would resolve to the empty
    // generated object, and `useParams().namespace` would be gone — the whole defect.
    const { entries, routes } = buildNavModel(
      [
        { label: 'Service desk', linkOnly: true, order: 40, path: '/service-desk/tenant-acme' },
        { order: 41, page: 'service-desk', path: '/service-desk/{namespace}' },
      ],
      { items: [] },
      'krateo-cmp',
    )
    expect(routes.map((route) => route.path)).toEqual(['/service-desk/{namespace}'])
    expect(routes[0].endpoint).toContain('page-service-desk')
    expect(routes[0].endpoint).toContain('krateo-cmp')
    // One entry, and it is the tenant's concrete link — not the brace-literal templated path.
    expect(entries.map((entry) => entry.key)).toEqual(['/service-desk/tenant-acme'])
  })

  it('link-only is NOT how you hide a route: an unlabelled link-only item contributes nothing', () => {
    // Guards against reaching for this flag to suppress a route. No label means no entry, and
    // link-only means no route, so such an item is silently inert — which is a configuration
    // mistake worth it being obvious about rather than a feature.
    const { entries, routes } = buildNavModel([{ linkOnly: true, path: '/nowhere' }], { items: [] })
    expect(entries).toHaveLength(0)
    expect(routes).toHaveLength(0)
  })

  it('omitting linkOnly leaves an item byte-identical to before the flag existed', () => {
    // The flag is additive: every existing nav item must be unaffected. `routes` feeds the router
    // and `entries` the sidebar, so a drift here would move every page in the portal.
    const items = [{ icon: 'fa-home', label: 'Home', order: 10, path: '/home', resourceRefId: 'home-page' }]
    const withFlag = buildNavModel([{ ...items[0], linkOnly: false }], resourcesRefs)
    const without = buildNavModel(items, resourcesRefs)
    expect(withFlag).toEqual(without)
    expect(without.routes).toHaveLength(1)
  })
})
