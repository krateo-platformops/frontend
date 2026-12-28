import { matchPath, matchRoutes, type RouteObject } from 'react-router'

/** The id of the route object whose children are the pages (RoutesProvider). */
export const SHELL_ROUTE_ID = 'shell'

/**
 * The route of the table's pages that serves an address, and the params it gives the page: the router's own ranking and
 * decoding. PageParamsProvider and the page read started from the NAV answer both ask here, so they cannot disagree.
 */
export const pageMatchAt = (pages: RouteObject[], pathname: string) => matchRoutes(pages, pathname)?.at(-1)

/** A nav path as react-router spells it. */
export const normalizeRouteParameters = (route: string) => {
  /**
  To map widgetData path to react-router path

  input: /compositions/{namespace}/{name}
  output: /compositions/:namespace/:name
  */
  let normalizeRoute = route
  if (normalizeRoute.endsWith('/')) {
    normalizeRoute = normalizeRoute.slice(0, -1)
  }
  const pattern = /\{([^}]+)\}/g
  return normalizeRoute.replace(pattern, ':$1')
}

/** The refused page whose address (a template, `{name}` for a parameter) matches the pathname, as the router matches it. */
export const deniedRouteAt = <T extends { path: string }>(denied: readonly T[], pathname: string): T | undefined =>
  denied.find((route) => matchPath({ end: true, path: normalizeRouteParameters(route.path) }, pathname))

/**
 * The routes a person may be OFFERED: the navigation's routes without the pages the identity was refused (`denied`).
 * A refused page stays a registered route, so opening it by its address still reaches the page's own answer (403,
 * decided by the server at every opening); but nothing that suggests a page (the palette, a next step, a
 * notification link, the landing) lists one that is known to refuse.
 */
export const offerableRoutes = <T extends { path: string }>(routes: readonly T[], denied: readonly { path: string }[]): T[] =>
  (denied.length === 0 ? [...routes] : routes.filter((route) => !deniedRouteAt(denied, route.path)))

/**
 * The page `/` opens, which "Go to {page}" names: the declared landing when the navigation has one, else the first page not
 * known to be refused (the Menu's own rule, the same two steps), else the first. Undefined while there is no navigation yet.
 */
export const homeRoute = <T extends { path: string }>(routes: readonly T[], denied: readonly { path: string }[], landing?: string): T | undefined =>
  (landing ? routes.find((route) => route.path === landing) : undefined) ?? offerableRoutes(routes, denied)[0] ?? routes[0]
