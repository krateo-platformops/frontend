/**
 * THE ROUTE MAP AT STARTUP, NOT AFTER THE SIDEBAR HAS RENDERED.
 *
 * The frontend learns which page widget serves a URL from the navigation Menu (navModel's routes).
 * The Menu sits inside the INIT Layout's sider, so before this its routes arrived only after the shell,
 * its children and the Menu had all been fetched AND rendered; the page request waited for that, and
 * a landing on `/` waited again for the Menu's redirect. snowplow's bench (run 30, frontend 1.8.44)
 * measured it: the dashboard page request started 510 ms into a landing, 215 ms after the last shell
 * response, while every request itself took 3-8 ms.
 *
 * With `api.NAV` set (the navigation Menu's /call endpoint), the shell reads that Menu at mount, in
 * parallel with INIT, and registers its routes (and resolves `/`) as soon as it answers. The read is
 * the SAME query as the Menu's own: same chrome scope, same endpoint string (rebuilt through
 * getResourceEndpoint, the builder WidgetRenderer uses for a child ref), so the Menu renders from the
 * cache and nothing is fetched twice. The Menu still registers its routes too; registerRoutes and
 * updateMenuRoutes ignore content-equal routes, so the second call changes nothing.
 *
 * The same answer also starts the PAGE's read (PageReadAtNav below): WidgetPage mounts in the Layout's
 * content slot, after app-shell has answered and rendered, which kept the page read ~320 ms behind the
 * NAV answer on the bench (run 32). Without `api.NAV` there is no early answer, so neither happens.
 *
 * Without `api.NAV`, nothing changes: the Menu remains the only route source.
 */
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router'

import { useConfigContext } from '../../context/ConfigContext'
import { parseFragment } from '../../context/pageFragment'
import { usePageParams } from '../../context/PageParamsContext'
import { createRoute, useRoutesContext } from '../../context/RoutesContext'
import { prefetchPage } from '../../hooks/prefetchPage'
import { isWidgetLiveRefreshEnabled } from '../../hooks/refreshSse'
import { buildExtrasParam, useWidgetQuery } from '../../hooks/useWidgetQuery'
import { useWidgetTransport } from '../../transport/widgetTransport'
import { getUserInfo } from '../../utils/getUserInfo'
import { carryScopeParams } from '../../utils/navigation'
import { getResourceEndpoint } from '../../utils/utils'
import { buildNavModel, type InlineNavItem, landingPath } from '../../widgets/Menu/navModel'

/** `api.NAV` rebuilt in the exact form a child ref's endpoint takes, or null when it is not a /call read of a named widget. */
export const navEndpoint = (nav: string | undefined): string | null => {
  if (!nav) { return null }
  const query = new URLSearchParams(nav.split('?')[1] ?? '')
  const resource = query.get('resource')
  const apiVersion = query.get('apiVersion')
  const name = query.get('name')
  if (!nav.split('?')[0].endsWith('/call') || !resource || !apiVersion || !name) { return null }
  return getResourceEndpoint({ apiVersion, name, namespace: query.get('namespace') ?? undefined, resource })
}

const NavRoutesFromMenu = ({ endpoint }: { endpoint: string }) => {
  const { config } = useConfigContext()
  const { registerRoutes, updateMenuRoutes } = useRoutesContext()
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const { queryResult } = useWidgetQuery(endpoint)
  const widget = queryResult.data
  const namespace = config?.params.FRONTEND_NAMESPACE

  useEffect(() => {
    if (!widget || typeof widget.status === 'string' || !widget.status) { return }
    const { resourcesRefs, widgetData } = widget.status
    // As WidgetRenderer hands the Menu its refs: only the allowed ones.
    const allowedRefs = { ...resourcesRefs, items: resourcesRefs?.items?.filter(({ allowed }) => allowed) ?? [] }
    const { home, items = [] } = (widgetData as { home?: string; items?: InlineNavItem[] } | undefined) ?? {}
    const { routes } = buildNavModel(items, allowedRefs, namespace)
    if (routes.length === 0) { return }
    updateMenuRoutes(routes)
    registerRoutes(routes.flatMap((route) => (route.endpoint ? [createRoute({ endpoint: route.endpoint, path: route.path })] : [])))
    if (pathname === '/') {
      void navigate(carryScopeParams(landingPath(home, routes)))
    }
  }, [widget, namespace, pathname, navigate, registerRoutes, updateMenuRoutes])

  return null
}

/**
 * Starts the read of the page the address shows, as soon as the routes are registered, concurrently with
 * the shell. Once per landing: the first address that is not `/` once a route map exists (a landing on `/`
 * is redirected to the first route and is read then). Later navigations are WidgetPage's own.
 *
 * The page is picked the way WidgetPage picks it (the menu route whose path is the pathname), and the read
 * is keyed the way its query will be (page scope: this location's search and route params, the caller's
 * identity), so WidgetPage joins it. Whether the cascade below it continues is the route's say
 * (prefetchPage): it stops once the address is no longer the one this started for.
 */
const PageReadAtNav = () => {
  const { config } = useConfigContext()
  const { menuRoutes } = useRoutesContext()
  const { pathname, search } = useLocation()
  const [searchParams] = useSearchParams()
  const routeParams = usePageParams()
  const transport = useWidgetTransport()
  const queryClient = useQueryClient()
  const started = useRef(false)
  const address = useRef<{ pathname: string; search: string } | null>(null)

  useEffect(() => {
    address.current = { pathname, search }
    return () => { address.current = null }
  }, [pathname, search])

  useEffect(() => {
    if (started.current || !config || menuRoutes.length === 0 || pathname === '/') { return }
    started.current = true
    const endpoint = menuRoutes.find((route) => route.path === pathname)?.resourceRef?.path
    if (!endpoint) { return }
    const { displayName, username } = getUserInfo()
    const injectIdentity = !config.api.SNOWPLOW_IDENTITY_INJECTION && transport.identity === 'signed-in'
    prefetchPage(queryClient, endpoint, {
      baseUrl: config.api.SNOWPLOW_API_BASE_URL,
      childExtrasParam: (fragmentExtras) => buildExtrasParam(searchParams, routeParams, displayName, username, injectIdentity, undefined, fragmentExtras),
      extrasParam: buildExtrasParam(searchParams, routeParams, displayName, username, injectIdentity),
      fragment: parseFragment(window.location.hash),
      isWanted: () => address.current?.pathname === pathname && address.current.search === search,
      liveRefresh: isWidgetLiveRefreshEnabled(config) && transport.live,
      search: searchParams,
      transport,
    })
  }, [config, menuRoutes, pathname, queryClient, routeParams, search, searchParams, transport])

  return null
}

const NavRoutesPrefetch = () => {
  const { config } = useConfigContext()
  const endpoint = navEndpoint(config?.api.NAV)
  return endpoint ? <><NavRoutesFromMenu endpoint={endpoint} /><PageReadAtNav /></> : null
}

export default NavRoutesPrefetch
