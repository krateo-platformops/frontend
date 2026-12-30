// @vitest-environment jsdom
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import type { AppRoute } from '../../context/RoutesContext'

const matchesRef: { current: { pathname: string }[] } = { current: [] }
const builderRoutes: string[] = []
vi.mock('../../builders/builderRegistry', () => ({
  builderRegistry: { get: ({ route }: { route: string }) => (builderRoutes.includes(route) ? {} : undefined) },
  subscribeBuilders: () => () => undefined,
}))
const menuRoutesRef: { current: AppRoute[] } = { current: [] }

vi.mock('react-router', () => ({
  Link: ({ children, to }: { children: React.ReactNode; to: string }) => <a href={to}>{children}</a>,
  useMatches: () => matchesRef.current,
}))
vi.mock('../../context/RoutesContext', () => ({
  useRoutesContext: () => ({ menuRoutes: menuRoutesRef.current }),
}))

const { i18n, loadCatalog } = await import('../../i18n/i18n')
// The Italian catalog is a file of its own, fetched when the language is wanted; a test that switches by hand asks for it first.
await loadCatalog('it')
const { default: Breadcrumb, splitLeaf } = await import('./Breadcrumb')
const { default: styles } = await import('./Breadcrumb.module.css')

// Auto-cleanup is not registered here (no jest-dom/testing-library setup file), so renders
// would otherwise accumulate across tests and every query would find duplicates.
afterEach(cleanup)

const route = (path: string, title?: string): AppRoute => ({ path, resourceRefId: path, title })

const renderAt = (pathname: string, routes: AppRoute[]) => {
  matchesRef.current = [{ pathname: '/' }, { pathname }]
  menuRoutesRef.current = routes
  return render(<Breadcrumb />)
}

describe('Breadcrumb — the section crumb links only where a list route exists', () => {
  it('links the section when the nav declares that list route', () => {
    renderAt('/compositions/demo/app', [route('/compositions', 'Compositions')])
    expect(screen.getByRole('link', { name: 'Compositions' }).getAttribute('href')).toBe('/compositions')
  })

  // The regression this test exists for. The nav declares only the six-segment
  // /resources/{namespace}/{group}/{version}/{plural}/{name} detail route — there is no
  // /resources list page — so linking the section crumb produced a 404 on every generic
  // resource page, which is a heavily used drill target from composition and incident tables.
  it('does NOT link the section when no such list route is declared', () => {
    renderAt('/resources/demo/apps/v1/deployments/web', [
      route('/resources/:namespace/:group/:version/:plural/:name'),
    ])
    expect(screen.queryByRole('link', { name: 'Resources' })).toBeNull()
    expect(screen.getByTitle('Resources')).toBeTruthy()
  })

  it('still links the namespace crumb on a composition detail route', () => {
    renderAt('/compositions/demo/app', [route('/compositions', 'Compositions')])
    expect(screen.getByRole('link', { name: 'demo' }).getAttribute('href')).toBe('/compositions/demo')
  })

  it('never links the leaf, even when a route of that name exists', () => {
    renderAt('/compositions/demo', [route('/compositions', 'Compositions'), route('/compositions/demo')])
    expect(screen.queryByRole('link', { name: 'demo' })).toBeNull()
    expect(screen.getByTitle('demo')).toBeTruthy()
  })
})

describe('Breadcrumb — a deeper crumb that is a labelled page route shows its nav label', () => {
  const routes = [route('/settings', 'Settings'), route('/settings/capabilities', 'Capabilities & roles'), route('/settings/unlabelled')]

  it('writes the label, not the slug, for /settings/capabilities', () => {
    renderAt('/settings/capabilities', routes)
    expect(screen.getByTitle('Capabilities & roles')).toBeTruthy()
    expect(screen.queryByTitle('capabilities')).toBeNull()
  })

  it('writes the label the nav carries in the language it was resolved in', () => {
    renderAt('/settings/capabilities', [route('/settings', 'Impostazioni'), route('/settings/capabilities', 'Capacità e ruoli')])
    expect(screen.getByTitle('Impostazioni')).toBeTruthy()
    expect(screen.getByTitle('Capacità e ruoli')).toBeTruthy()
  })

  it('keeps the slug for a route with no label, and a resource name that is no route', () => {
    renderAt('/settings/unlabelled', routes)
    expect(screen.getByTitle('unlabelled')).toBeTruthy()
    cleanup()
    renderAt('/compositions/demo/app', [route('/compositions', 'Compositions')])
    expect(screen.getByTitle('demo')).toBeTruthy()
    expect(screen.getByTitle('app')).toBeTruthy()
  })
})

// BC-1 (UX audit, 2026-11-25).
describe('Breadcrumb — names as they are, cut in the middle, none on a first-level page', () => {
  it('draws nothing on a first-level page, where it only repeated the title, wrapper included', () => {
    const { container } = renderAt('/compositions', [route('/compositions', 'Compositions')])
    expect(container.innerHTML).toBe('')
  })

  it('only the section crumb is the upper-case eyebrow; route words and names keep their case', () => {
    renderAt('/reviews/runs/rr-20261124-0200', [route('/reviews', 'Platform review')])
    expect(screen.getByTitle('Platform review').classList.contains(styles.section)).toBe(true)
    expect(screen.getByTitle('Runs').classList.contains(styles.section)).toBe(false)
    expect(screen.getByTitle('rr-20261124-0200').classList.contains(styles.section)).toBe(false)
    const css = readFileSync(join(__dirname, 'Breadcrumb.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')
    const transforms = [...css.matchAll(/([^{};]+)\{[^{}]*text-transform:\s*uppercase/g)].map((match) => match[1].trim())
    expect(transforms).toEqual(['&.section'])
  })

  it('a long name is drawn as a head that shortens and a tail that stays, the whole name its title', () => {
    const name = 'sre-certificate-expiry-warning-20261123-1'
    renderAt(`/incidents/krateo-system/${name}`, [route('/incidents', 'Incidents')])
    const leaf = screen.getByTitle(name)
    expect(leaf.querySelector(`.${styles.leafHead}`)?.textContent).toBe('sre-certificate-expiry-warning')
    expect(leaf.querySelector(`.${styles.leafTail}`)?.textContent).toBe('-20261123-1')
    expect(leaf.textContent).toBe(name)
  })

  it('splits at a separator within the end when there is one, by length when not, and not at all when short', () => {
    expect(splitLeaf('event-feedback-form')).toBeUndefined()
    expect(splitLeaf('4bf92f3577b34da6a3ce929d0e0e4736')).toEqual(['4bf92f3577b34da6a3', 'ce929d0e0e4736'])
    expect(splitLeaf('acmefeedbacks-v0-1-0-controller-manager')).toEqual(['acmefeedbacks-v0-1-0-controller', '-manager'])
  })
})

// UX audit P25 / C1 (portal design-system audit, 2026-12): the builders' last crumb read the raw route word.
describe('Breadcrumb — a builder route ends on "Compose"', () => {
  it('writes Compose, not the lower-case route word, for a builder\'s /compose route', () => {
    builderRoutes.push('/portal-builder/compose')
    renderAt('/portal-builder/compose', [route('/portal-builder', 'Portal Builder')])
    expect(screen.getByTitle('Compose')).toBeTruthy()
    expect(screen.queryByTitle('compose')).toBeNull()
  })

  afterEach(() => { builderRoutes.length = 0 })

  it('leaves a resource that is merely NAMED compose alone: names are case-sensitive', () => {
    renderAt('/compositions/demo/compose', [route('/compositions', 'Compositions')])
    expect(screen.getByTitle('compose')).toBeTruthy()
  })
})

// WCAG 1.4.10, C1: at 390px a six-segment resource path was 438px wide. The geometry is measured in a
// browser (the portal audit's harness); this holds the rules that make it possible.
describe('Breadcrumb — the crumbs between the section and the leaf may shorten', () => {
  const css = readFileSync(join(__dirname, 'Breadcrumb.module.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '')

  it('only the section crumb and the separators are pinned; middle crumbs and the leaf can shrink', () => {
    const pinned = [...css.matchAll(/([^{}]+)\{[^{}]*flex-shrink:\s*0/g)].map((match) => match[1].trim())
    expect(pinned).toEqual([':global(.ant-breadcrumb > ol > li:first-child),\n:global(.ant-breadcrumb-separator)'])
  })

  it('every crumb ellipsizes instead of overflowing its box', () => {
    const item = css.match(/\.breadcrumbItem \{([\s\S]*?)\n\}/)?.[1] ?? ''
    expect(item).toMatch(/overflow:\s*hidden/)
    expect(item).toMatch(/text-overflow:\s*ellipsis/)
  })
})

// The two pages that end on an action word. Matched on the whole route shape, so a NAME that is the same word is left alone.
describe('Breadcrumb — an action page ends on its word, a name that is the same word does not', () => {
  const routes = [route('/marketplace', 'Marketplace'), route('/blueprints', 'Blueprints'), route('/compositions', 'Compositions'), route('/alerts', 'Alerts')]

  it('writes Install for /marketplace/<name>/install and New for /blueprints/<namespace>/<name>/new', () => {
    renderAt('/marketplace/postgres/install', routes)
    expect(screen.getByTitle('Install')).toBeTruthy()
    expect(screen.queryByTitle('install')).toBeNull()
    cleanup()
    renderAt('/blueprints/krateo-system/postgres/new', routes)
    expect(screen.getByTitle('New')).toBeTruthy()
    expect(screen.queryByTitle('new')).toBeNull()
    cleanup()
    renderAt('/alerts/new', routes)
    expect(screen.getByTitle('New')).toBeTruthy()
  })

  it('leaves a composition named install or new alone', () => {
    renderAt('/compositions/demo/install', routes)
    expect(screen.getByTitle('install')).toBeTruthy()
    expect(screen.queryByTitle('Install')).toBeNull()
    cleanup()
    renderAt('/compositions/demo/new', routes)
    expect(screen.getByTitle('new')).toBeTruthy()
    expect(screen.queryByTitle('New')).toBeNull()
  })

  it('leaves a blueprint named new, a marketplace entry named install and an alert named new alone', () => {
    renderAt('/blueprints/demo/new', routes)
    expect(screen.getByTitle('new')).toBeTruthy()
    cleanup()
    renderAt('/marketplace/install', routes)
    expect(screen.getByTitle('install')).toBeTruthy()
    cleanup()
    renderAt('/alerts/demo/new', routes)
    expect(screen.getByTitle('new')).toBeTruthy()
    expect(screen.queryByTitle('New')).toBeNull()
  })
})

// The portal's pages whose last part is an action, and the Settings sections that are tabs, not nav entries. Matched on the WHOLE route
// shape: a namespace or a blueprint that carries the same word is a name and stays as it is.
describe('Breadcrumb — whole shapes the nav does not label', () => {
  const routes = [route('/settings', 'Settings'), route('/blueprints', 'Blueprints'), route('/service-desk', 'Service desk'), route('/alerts', 'Alerts'), route('/compositions', 'Compositions')]
  const words = () => [...document.querySelectorAll('[title]')].map((node) => node.getAttribute('title'))
  const draw = (pathname: string, nav = routes) => {
    cleanup()
    renderAt(pathname, nav)

    return words()
  }

  describe.each([
    ['en', { access: 'Access', marketplace: 'Marketplace', new: 'New', onboard: 'Onboard', registries: 'Registries', users: 'Users' }],
    ['it', { access: 'Accesso', marketplace: 'Marketplace', new: 'Crea', onboard: 'Onboarding', registries: 'Registry', users: 'Utenti' }],
  ] as const)('in %s', (language, say) => {
    afterEach(async () => { await i18n.changeLanguage('en') })
    const as = async (pathname: string) => {
      await i18n.changeLanguage(language)

      return draw(pathname)
    }

    it('writes the action of /blueprints/onboard, /service-desk/new, /settings/users/new and /alerts/new', async () => {
      expect(await as('/blueprints/onboard')).toEqual(['Blueprints', say.onboard])
      expect(await as('/service-desk/new')).toEqual(['Service desk', say.new])
      expect(await as('/settings/users/new')).toEqual(['Settings', say.users, say.new])
      expect(await as('/alerts/new')).toEqual(['Alerts', say.new])
    })

    it('writes the sections of /settings/marketplace/registries/new and /settings/access, not their slugs', async () => {
      expect(await as('/settings/marketplace/registries/new')).toEqual(['Settings', say.marketplace, say.registries, say.new])
      expect(await as('/settings/access')).toEqual(['Settings', say.access])
    })

    it('leaves a namespace, a blueprint or a user named like those words alone', async () => {
      expect(await as('/compositions/users/onboard')).toEqual(['Compositions', 'users', 'onboard'])
      expect(await as('/blueprints/users/new')).toEqual(['Blueprints', 'users', 'new'])
      expect(await as('/blueprints/onboard/new')).toEqual(['Blueprints', 'onboard', 'new'])
      expect(await as('/settings/users/onboard')).toEqual(['Settings', say.users, 'onboard'])
      expect(await as('/alerts/new/new')).toEqual(['Alerts', 'new', 'new'])
    })
  })

  it('the nav\'s own label wins over the shape: a section the nav labels keeps its label', () => {
    expect(draw('/settings/users/new', [...routes, route('/settings/users', 'Team members')])).toEqual(['Settings', 'Team members', 'New'])
  })
})

// Every address a page of the portal declares (its `krateo.io/nav-path`), `{...}` standing for a name. A new page's address belongs here.
const PAGE_ADDRESSES = `
  /access-requests /agents /agents/{namespace}/{name} /agents/new /agents/policies /agents/policies/new /alerts /alerts/{namespace}/{name}
  /alerts/new /audit /blueprint-builder /blueprints /blueprints/{namespace}/{name} /blueprints/{namespace}/{name}/new /blueprints/onboard
  /clusters /clusters/{namespace}/{name} /clusters/register /compositions /compositions/{namespace}/{name} /controller-builder
  /controller-builder/configure/{namespace}/{name} /controller-pools/{poolNamespace}/{poolName} /dashboard /groups /groups/{id} /incidents /incidents/{namespace}/{name} /marketplace
  /marketplace/{name} /marketplace/{name}/install /observability /observability/components/{name} /observability/traces/{traceId}
  /portal-builder /resources/{namespace}/{group}/{version}/{plural}/{name} /reviews /reviews/proposals/{name} /reviews/runs/{name} /search
  /service-desk /service-desk/{namespace}/{name} /service-desk/new /settings /settings/access/{username} /settings/access/{username}/change
  /settings/marketplace/registries/new /settings/users/{username}/group /settings/users/{username}/password /settings/users/created/{username}
  /settings/users/new
`.trim().split(/\s+/)

describe('Breadcrumb — no word of a page address is drawn as it is in the address', () => {
  // The first-level pages the nav labels. `resources` and `controller-pools` are none of them: they have no page of their own.
  const sections = [...new Set(PAGE_ADDRESSES.map((address) => address.split('/')[1]))].filter((section) => !['controller-pools', 'resources'].includes(section))
  const routes = sections.map((section) => route(`/${section}`, `The ${section} page`))

  it('names every fixed word of every address, and leaves every name alone', () => {
    const raw: string[] = []
    let drawn = 0
    for (const address of PAGE_ADDRESSES) {
      const shape = address.split('/').filter(Boolean)
      // A first-level page draws no breadcrumb.
      if (shape.length < 2) { continue }
      const parts = shape.map((part) => (part.startsWith('{') ? `the-${part.slice(1, -1).toLowerCase()}` : part))
      const { container } = renderAt(`/${parts.join('/')}`, routes)
      const crumbs = [...container.querySelectorAll(`.${styles.breadcrumbItem}`)].map((crumb) => crumb.getAttribute('title'))
      expect(crumbs).toHaveLength(parts.length)
      shape.forEach((part, at) => {
        if (part.startsWith('{')) {
          expect(crumbs[at]).toBe(parts[at])
        } else if (crumbs[at] === part) {
          raw.push(`${address}: ${part}`)
        }
      })
      drawn += 1
      cleanup()
    }
    expect(drawn).toBe(32)
    expect(raw).toEqual([])
  })
})
