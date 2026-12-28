/**
 * WHICH PAGE THE ADDRESS SHOWS, FROM THE NAV ANSWER ALONE, and the read of it.
 *
 * Pure (no React): the NAV read's `onAnswer` (hooks/prefetchNav) runs it in the task that received the
 * answer. It resolves the address the way the Menu and WidgetPage will, then hands the page to
 * `prefetchPage`:
 *   - `/` is not a page: it is redirected to the landing (`landing ?? routes[0]`, scope params carried),
 *     which is the address read here, so the redirect that follows finds the page already in flight;
 *   - any other address is read as it stands, when the router will serve it with a menu route: the same match
 *     over the same table (context/routePath pageMatchAt), so a path with parameters is read too;
 *   - the page's endpoint and extras are the ones its own route and query will build: the parameters put into
 *     the endpoint, then the address's query, the route params and the caller's identity.
 * Whether a read is still wanted is a statement about the ADDRESS, read from `window.location` when asked.
 */
import type { QueryClient } from '@tanstack/react-query'
import type { RouteObject } from 'react-router'

import { mergeShellChildren } from '../../builders/host/builderRoutes'
import { parseFragment } from '../../context/pageFragment'
import { outsideReservedSpace } from '../../context/reservedSpace'
import { normalizeRouteParameters, pageMatchAt, SHELL_ROUTE_ID } from '../../context/routePath'
import { type AppRoute, createRoute, type DeniedRoute, substituteEndpointParams } from '../../context/RoutesContext'
import { prefetchPage } from '../../hooks/prefetchPage'
import { buildExtrasParam } from '../../hooks/useWidgetQuery'
import { resolveWidgetKeys } from '../../i18n/resolveWidget'
import type { WidgetTransport } from '../../transport/widgetTransport'
import type { Widget } from '../../types/Widget'
import { carryScopeParams } from '../../utils/navigation'
import { buildNavModel, type InlineNavItem } from '../../widgets/Menu/navModel'
import { partitionRefs } from '../RefChild/partitionRefs'

/**
 * The routes, the landing and the refused pages a NAV answer declares; null when it declares no route (or is not an answer).
 *
 * THE ONE PLACE BOTH EARLY READERS (the prefetch at mount, NavRoutesFromMenu) BUILD THE MODEL, AS THE MENU DOES: the answer's
 * `*Key` siblings are resolved first (the Menu's widget has them resolved by WidgetRenderer), so a route's title is the page's name
 * in the viewer's language and not the English literal; and the refusals are read as WidgetRenderer reads them, so the landing and
 * the refused pages are the Menu's own. Whoever writes the routes last writes the same thing.
 */
export const navModelOf = (menu: Widget, namespace: string | undefined): { denied: DeniedRoute[]; landing: string | undefined; routes: AppRoute[] } | null => {
  const keyed = resolveWidgetKeys(menu, 'Menu @ nav')
  if (typeof keyed.status === 'string' || !keyed.status) { return null }
  const { resourcesRefs, widgetData } = keyed.status
  const { deniedRefIds, failedRefs } = partitionRefs(resourcesRefs)
  // As WidgetRenderer hands the Menu its refs: only the allowed ones.
  const allowedRefs = { ...resourcesRefs, items: resourcesRefs?.items?.filter(({ allowed }) => allowed) ?? [] }
  const items = ((widgetData as { items?: InlineNavItem[] } | undefined)?.items ?? [])
  const { denied, landing, routes } = buildNavModel(items, allowedRefs, namespace, deniedRefIds, failedRefs)
  return routes.length === 0 ? null : { denied, landing, routes }
}

/** The shell's route objects for the menu's routes: what `registerRoutes` takes. */
export const routeObjectsOf = (routes: readonly AppRoute[]) =>
  routes.flatMap((route) => (route.endpoint ? [createRoute({ endpoint: route.endpoint, path: route.path })] : []))

/** Where `/` goes: the landing page, scope params carried (the address's own, read from `here`). */
export const landingTarget = (routes: readonly AppRoute[], landing: string | undefined, here: { pathname: string; search: string }): string =>
  carryScopeParams(landing ?? routes[0].path, here.search, here.pathname)

export interface PageReadEnv {
  readonly baseUrl: string
  readonly displayName: string | undefined
  readonly username: string | undefined
  readonly injectIdentity: boolean
  readonly liveRefresh: boolean
  readonly transport: Pick<WidgetTransport, 'fetch' | 'onUnauthorized'>
  /** The address, read when called. Defaults to the window's. */
  readonly location?: () => { hash: string; pathname: string; search: string }
  /** The route table as it stands (RoutesContext `routes`): what the app serves itself keeps its say in the match. */
  readonly table?: readonly RouteObject[]
}

/**
 * The menu route the router will serve an address with, and its params: the table as `registerRoutes` will make it from
 * the one there is (`table`) and the menu's routes, matched as the pages are.
 */
const menuPageAt = (table: readonly RouteObject[], routes: readonly AppRoute[], pathname: string) => {
  const served = table.find((route) => route.id === SHELL_ROUTE_ID)?.children ?? []
  const pages = mergeShellChildren(served, outsideReservedSpace(routeObjectsOf(routes), 'navigation'))
  const match = pageMatchAt(pages, pathname)
  const route = match && routes.find((entry) => entry.endpoint && normalizeRouteParameters(entry.path) === match.route.path)
  return match && route ? { params: match.params, route } : undefined
}

/** Start the read of the page the address shows, given the routes. Returns whether a page was found. */
export const startPageRead = (queryClient: QueryClient, routes: readonly AppRoute[], landing: string | undefined, env: PageReadEnv): boolean => {
  const where = env.location ?? (() => window.location)
  const here = where()
  const redirecting = here.pathname === '/'
  const target = redirecting ? landingTarget(routes, landing, here) : `${here.pathname}${here.search}`
  const [targetPath, targetQuery = ''] = target.split('?')
  const page = menuPageAt(env.table ?? [], routes, targetPath)
  // A route whose ref is not resolved (refused, or not checked) is left to the page itself.
  if (!page?.route.resourceRef?.path || !page.route.endpoint) { return false }
  const endpoint = substituteEndpointParams(page.route.endpoint, page.params as Record<string, string>)
  const search = new URLSearchParams(targetQuery)
  prefetchPage(queryClient, endpoint, {
    baseUrl: env.baseUrl,
    childExtrasParam: (fragmentExtras) => buildExtrasParam(search, page.params, env.displayName, env.username, env.injectIdentity, undefined, fragmentExtras),
    extrasParam: buildExtrasParam(search, page.params, env.displayName, env.username, env.injectIdentity),
    fragment: parseFragment(here.hash),
    isWanted: () => {
      const now = where()
      // Still on `/` while the redirect to this page is on its way counts as showing it.
      return (redirecting && now.pathname === '/') || (now.pathname === targetPath && now.search === (targetQuery ? `?${targetQuery}` : ''))
    },
    liveRefresh: env.liveRefresh,
    search,
    transport: env.transport,
  })
  return true
}
