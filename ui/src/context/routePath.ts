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
