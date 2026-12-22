import { matchPath } from 'react-router'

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
