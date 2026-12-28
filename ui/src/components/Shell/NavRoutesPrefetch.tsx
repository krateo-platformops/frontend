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
 * The same answer starts the PAGE's read, and does it OUTSIDE React (hooks/prefetchNav, ./navPageRead): the
 * read is started by a mount effect and its answer is acted on in the task that received it. Acting on it
 * from a component took two commits and two effect flushes (run 32, frontend 1.8.97: ~320 ms behind the
 * NAV answer; frontend 1.8.143: NAV at +122 ms, page request at +479 ms, behind the shell's own renders and,
 * on a landing on `/`, behind the router transition of the redirect). Without `api.NAV` there is no early
 * answer, so neither happens.
 *
 * Without `api.NAV`, nothing changes: the Menu remains the only route source.
 */
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { useLocation, useNavigate } from 'react-router'

import { useConfigContext } from '../../context/ConfigContext'
import { useRoutesContext } from '../../context/RoutesContext'
import { prefetchNav } from '../../hooks/prefetchNav'
import { isWidgetLiveRefreshEnabled } from '../../hooks/refreshSse'
import { shouldInjectIdentity, useWidgetQuery } from '../../hooks/useWidgetQuery'
import { useLocale } from '../../i18n'
import { useWidgetTransport } from '../../transport/widgetTransport'
import { getUserInfo } from '../../utils/getUserInfo'
import { carryScopeParams } from '../../utils/navigation'
import { getResourceEndpoint } from '../../utils/utils'

import { landingTarget, navModelOf, routeObjectsOf, startPageRead } from './navPageRead'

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
  const locale = useLocale()
  const namespace = config?.params.FRONTEND_NAMESPACE

  useEffect(() => {
    if (!widget) { return }
    const model = navModelOf(widget, namespace)
    if (!model) { return }
    const { denied, landing, routes } = model
    updateMenuRoutes(routes, denied, landing)
    registerRoutes(routeObjectsOf(routes))
    if (pathname === '/') {
      void navigate(carryScopeParams(landing ?? routes[0].path))
    }
    // `locale` is no argument of navModelOf: the key resolver reads it through the i18n instance, and a language change writes the titles again.
  }, [widget, namespace, pathname, locale, navigate, registerRoutes, updateMenuRoutes])

  return null
}

/**
 * Starts the NAV read at shell mount and acts on its answer in the same task (hooks/prefetchNav): the
 * page the address shows is requested then, not after two React commits. `NavRoutesFromMenu` and the
 * Menu join the cached read, so NAV is read once. Once per mount; a shell remounted over a cached answer
 * starts the page from it at once.
 */
const NavReadAtMount = ({ endpoint }: { endpoint: string }) => {
  const { config } = useConfigContext()
  const transport = useWidgetTransport()
  const queryClient = useQueryClient()
  const { registerRoutes, routes: table, updateMenuRoutes } = useRoutesContext()
  const navigate = useNavigate()
  // Read when NAV answers, not a reason to start anything again.
  const tableRef = useRef(table)
  tableRef.current = table

  useEffect(() => {
    if (!config) { return }
    const { displayName, username } = getUserInfo()
    const injectIdentity = shouldInjectIdentity(config, transport)
    const liveRefresh = isWidgetLiveRefreshEnabled(config) && transport.live
    const baseUrl = config.api.SNOWPLOW_API_BASE_URL
    prefetchNav(queryClient, endpoint, {
      baseUrl,
      displayName,
      injectIdentity,
      liveRefresh,
      onAnswer: (menu) => {
        const model = navModelOf(menu, config.params.FRONTEND_NAMESPACE)
        if (!model) { return }
        startPageRead(queryClient, model.routes, model.landing, { baseUrl, displayName, injectIdentity, liveRefresh, table: tableRef.current, transport, username })
        // `/` is not a page: leave it for the landing NOW, synchronously, once the page's read is on its way.
        // The redirect from an effect (NavRoutesFromMenu, the Menu) is a router TRANSITION, which the shell's
        // own query updates keep restarting, so the landing page was drawn only after they had settled
        // (frontend 1.8.143: ~+480 ms on a bench whose every /call answers in 5-28 ms). `replace`: `/` is
        // not a place to come back to (Back would only redirect again). The address moves FIRST and the
        // routes are registered after, so a Menu already mounted finds `/` gone and does not navigate a
        // second time; its effect only redirects while the address is `/`. Both are flushed synchronously.
        // Only this one redirect is synchronous; every other navigation is unchanged. In a microtask, so it
        // is never inside a lifecycle method (an answer already cached is delivered from this effect).
        queueMicrotask(() => {
          if (window.location.pathname !== '/') { return }
          void (async () => {
            await navigate(landingTarget(model.routes, model.landing, window.location), { flushSync: true, replace: true })
            flushSync(() => {
              updateMenuRoutes(model.routes, model.denied, model.landing)
              registerRoutes(routeObjectsOf(model.routes))
            })
          })()
        })
      },
      transport,
      username,
    })
    // Once per shell: a re-render with a new transport object starts nothing (the key is known).
  }, [config, endpoint, navigate, queryClient, registerRoutes, transport, updateMenuRoutes])

  return null
}

const NavRoutesPrefetch = () => {
  const { config } = useConfigContext()
  const endpoint = navEndpoint(config?.api.NAV)
  return endpoint ? <><NavReadAtMount endpoint={endpoint} /><NavRoutesFromMenu endpoint={endpoint} /></> : null
}

export default NavRoutesPrefetch
