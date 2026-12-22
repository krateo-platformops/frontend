/**
 * Which links in an agent's answer are the portal's own pages. A link the agent names with a full address that is on the portal's own
 * origin is a page of this app: it opens in the app (a route change, no new tab, the conversation stays where it is). Anything else
 * (another site, or an address the portal's server answers for something other than a page: the agents' proxies, the build assets, the
 * API paths) keeps opening in a new tab.
 */

/** First path segments the portal's own origin answers with something that is not a page (the agents' proxies, the build assets, the API). */
const NOT_PAGES = new Set(['agentiko', 'autopilot', 'assets', 'api', 'apis', 'call'])

/** The route (path, query, hash) to open in the app, or null when the address is not one of the portal's pages. */
export const portalRoute = (url: string, origin: string): string | null => {
  let parsed: URL
  try {
    parsed = new URL(url, origin)
  } catch {
    return null
  }
  if (parsed.origin !== origin || !/^https?:$/.test(parsed.protocol)) { return null }
  if (NOT_PAGES.has(parsed.pathname.split('/')[1] ?? '')) { return null }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`
}
