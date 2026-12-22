/**
 * Links a widget renders from data: a page of this app goes through the router (same tab, no reload),
 * anything else opens in a new tab. Shared by Markdown and Descriptions so the rule is stated once.
 *
 * A page of this app the person cannot open is drawn as its words, not as a link to a 404: the same
 * question the notifications drawer asks of an event's page ("is it in the person's navigation",
 * Notifications/notificationsModel canOpenPath), asked of the route table the shell serves from.
 */
import type { ReactNode } from 'react'
import { useContext, useMemo } from 'react'
import { Link, useInRouterContext, type RouteObject } from 'react-router'

import { offerableRoutes } from '../../context/routePath'
import { isNavigationRoute, RoutesContext } from '../../context/RoutesContext'
import { useTranslation } from '../../i18n'
import { canOpenPath } from '../Notifications/notificationsModel'

import { isPathOfThisApp } from '../../transport/sameOriginPath'

/** A path of this app (`/login`, `/blueprints/…`), not `//host` or `/\host`. */
export const isAppPath = (href: string | undefined): href is string => isPathOfThisApp(href)

/** The pages the app serves itself, outside the navigation: sign-in, profile, public pages, Builders.
 * Not the `*` catch-all (it answers every address, a 404 included), and not the navigation's own
 * routes, which stay in the table after the navigation drops them: those are judged by `menuRoutes`. */
const servedByApp = (routes: readonly RouteObject[]): Array<{ path: string }> => routes.flatMap((route) => [
  ...(route.path && route.path !== '*' && !isNavigationRoute(route) ? [{ path: route.path }] : []),
  ...servedByApp(route.children ?? []),
])

const servedCache = new WeakMap<readonly RouteObject[], Array<{ path: string }>>()
const servedByAppOf = (routes: readonly RouteObject[]) => {
  let served = servedCache.get(routes)
  if (!served) {
    served = servedByApp(routes)
    servedCache.set(routes, served)
  }
  return served
}

/**
 * Whether a page of this app can be opened by the person: it is in their navigation, or it is a page
 * the app serves itself. Until the navigation has answered (no routes yet), or outside the app's
 * routes (a bare test, a preview), every page counts as openable, so a link never flashes as text.
 */
export const useAppPathOpenable = (href: string): boolean => {
  const context = useContext(RoutesContext)
  const menuRoutes = context?.menuRoutes
  const routes = context?.routes
  const deniedRoutes = context?.deniedRoutes
  return useMemo(() => {
    if (!menuRoutes?.length || !routes) { return true }
    // A refused page stays in the navigation's routes (the shell still answers it with its own 403), so it is not an
    // offer: the same list the palette, the notifications and the next steps are drawn from (offerableRoutes).
    return canOpenPath(offerableRoutes(menuRoutes, deniedRoutes ?? []), href) || canOpenPath(servedByAppOf(routes), href)
  }, [deniedRoutes, href, menuRoutes, routes])
}

/** The link's words, without the link: a page the person cannot open. The title says why. */
const UnavailablePage = ({ children }: { children: ReactNode }) => {
  const { t } = useTranslation()
  return <span data-app-link='unavailable' title={t('app.common.app-link.page-unavailable')}>{children}</span>
}

/**
 * A link to a page of this app (`/login`, `/compositions/…`): same tab, through the app's router,
 * so the page changes without a reload — as every link in the portal's own chrome does. It used to
 * open in a new tab like an external link, which split a public page's "Sign in" into a second tab.
 * Rendered outside a router (a bare test, a preview), it is a plain same-tab link. A page the person
 * cannot open (useAppPathOpenable) is its words only.
 */
export const AppPathLink = ({ children, href }: { children: ReactNode; href: string }) => {
  const inRouter = useInRouterContext()
  const openable = useAppPathOpenable(href)
  if (!openable) { return <UnavailablePage>{children}</UnavailablePage> }
  return inRouter ? <Link to={href}>{children}</Link> : <a href={href}>{children}</a>
}

/** A link from data: a page of this app through the router, anything else in a new tab. */
export const DataLink = ({ children, href }: { children: ReactNode; href: string }) => (
  isAppPath(href) ? <AppPathLink href={href}>{children}</AppPathLink> : <a href={href} rel='noopener noreferrer' target='_blank'>{children}</a>
)
