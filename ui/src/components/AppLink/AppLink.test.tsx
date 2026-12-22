// @vitest-environment jsdom
/**
 * A page of this app the person cannot open is drawn as its words, not as a link to a 404: the
 * notifications drawer's question (is the page in the person's navigation), asked of every in-app
 * link a widget draws from data. External links are never judged, and nothing turns to text before
 * the navigation has answered.
 */
import { cleanup, render, screen } from '@testing-library/react'
import type { ReactNode } from 'react'
import { MemoryRouter, type RouteObject } from 'react-router'
import { afterEach, beforeAll, describe, expect, it } from 'vitest'

import { type AppRoute, createRoute, RoutesContext, type RoutesContextType } from '../../context/RoutesContext'
import Descriptions from '../../widgets/Descriptions/Descriptions'

import { AppPathLink, DataLink } from './AppLink'

afterEach(cleanup)

// antd Descriptions reads matchMedia for its responsive columns; jsdom has none.
beforeAll(() => {
  const noop = () => undefined
  Object.defineProperty(window, 'matchMedia', {
    value: (query: string) => ({ addEventListener: noop, addListener: noop, dispatchEvent: () => false, matches: false, media: query, onchange: null, removeEventListener: noop, removeListener: noop }),
    writable: true,
  })
})

const NAV: AppRoute[] = [
  { path: '/compositions', resourceRefId: 'compositions' },
  { path: '/compositions/{namespace}/{name}', resourceRefId: 'composition' },
]

/** The table the shell serves from: the app's own pages, the catch-all, and what is passed in. */
const table = (shellChildren: RouteObject[] = []): RouteObject[] => [
  { path: '/login' },
  { path: '/public/:slug' },
  { children: [{ path: '/profile' }, { id: 'builder:portal', path: '/portal-builder/compose' }, ...shellChildren, { path: '*' }], id: 'shell' },
]

const routesValue = (menuRoutes: AppRoute[], routes: RouteObject[] = table(), deniedRoutes: RoutesContextType['deniedRoutes'] = []): RoutesContextType => ({
  deniedRoutes, isLoading: false, menuRoutes, registerRoutes: () => undefined, reloadRoutes: () => Promise.resolve(), routes, updateMenuRoutes: () => undefined,
})

const draw = (node: ReactNode, value?: RoutesContextType) => render(
  <MemoryRouter>{value ? <RoutesContext.Provider value={value}>{node}</RoutesContext.Provider> : node}</MemoryRouter>,
)

const UNAVAILABLE = 'This page isn’t available to you'

describe('in-app links the person cannot open', () => {
  it('a page in the navigation is a link, its query string and a template parameter included', () => {
    draw(<DataLink href='/compositions/demo/vm-1?tab=events'>vm-1</DataLink>, routesValue(NAV))
    expect(screen.getByRole('link', { name: 'vm-1' }).getAttribute('href')).toBe('/compositions/demo/vm-1?tab=events')
  })

  it('a page the person was refused stays in the navigation but is its words, not a link to the 403', () => {
    draw(<DataLink href='/compositions/demo/vm-1'>vm-1</DataLink>, routesValue(NAV, table(), [{ path: '/compositions/{namespace}/{name}' }] as never))
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('vm-1').getAttribute('title')).toBe(UNAVAILABLE)
  })

  it('a page not in the navigation is its words: no link, the reason as its title', () => {
    draw(<DataLink href='/blueprints/krateo-system/owner'>krateo-system/owner</DataLink>, routesValue(NAV))
    expect(screen.queryByRole('link')).toBeNull()
    const text = screen.getByText('krateo-system/owner')
    expect(text.tagName).toBe('SPAN')
    expect(text.getAttribute('title')).toBe(UNAVAILABLE)
  })

  it('the pages the app serves itself stay links: sign-in, profile, public pages, Builders', () => {
    for (const href of ['/login', '/profile', '/public/welcome', '/portal-builder/compose']) {
      draw(<AppPathLink href={href}>{href}</AppPathLink>, routesValue(NAV))
      expect(screen.getByRole('link', { name: href }).getAttribute('href')).toBe(href)
      cleanup()
    }
  })

  it('a navigation page dropped from the navigation is text, though its route is still registered', () => {
    const stale = createRoute({ endpoint: '/call?resource=flexes&name=page-blueprints', path: '/blueprints/{namespace}/{name}' })
    draw(<DataLink href='/blueprints/a/b'>a/b</DataLink>, routesValue(NAV, table([stale])))
    expect(screen.queryByRole('link')).toBeNull()
    expect(screen.getByText('a/b').getAttribute('title')).toBe(UNAVAILABLE)
  })

  it('while the navigation has not answered, every page is a link (no flash of text)', () => {
    draw(<DataLink href='/blueprints/a/b'>a/b</DataLink>, routesValue([]))
    expect(screen.getByRole('link', { name: 'a/b' }).getAttribute('href')).toBe('/blueprints/a/b')
  })

  it('outside the app\'s routes (a bare render), a link as before', () => {
    draw(<DataLink href='/blueprints/a/b'>a/b</DataLink>)
    expect(screen.getByRole('link', { name: 'a/b' }).getAttribute('href')).toBe('/blueprints/a/b')
  })

  it('an external link is never judged', () => {
    draw(<DataLink href='https://example.com/docs'>Docs</DataLink>, routesValue(NAV))
    expect(screen.getByRole('link', { name: 'Docs' }).getAttribute('target')).toBe('_blank')
  })

  it('a Descriptions value linking to a page the person cannot open reads as plain text', () => {
    draw(
      <Descriptions resourcesRefs={{ items: [] }} uid='d1' widgetData={{ items: [{ href: '/blueprints/a/b', label: 'Owner', value: 'a/b' }, { href: '/compositions', label: 'List', value: 'All' }] }} />,
      routesValue(NAV),
    )
    expect(screen.getByText('a/b').closest('a')).toBeNull()
    expect(screen.getByRole('link', { name: 'All' }).getAttribute('href')).toBe('/compositions')
  })
})
