/**
 * The route TABLE and its provider: the signed-in shell as a pathless layout route, the sign-in
 * pages, the public pages, and the Builders' and the navigation's routes merged into the shell.
 * Imported by the app root only — see context/RoutesContext.tsx for why it is not the same module.
 */
import { useQueryClient } from '@tanstack/react-query'
import type React from 'react'
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { type NonIndexRouteObject, type RouteObject, useRoutes } from 'react-router'

import { currentBuilderRegistry, subscribeBuilders } from '../builders/builderRegistry'
import { builderRoutes, builderRoutesSignature, mergeShellChildren, replaceBuilderRoutes } from '../builders/host/builderRoutes'
import ShellRoute from '../components/Shell'
import WidgetPage from '../components/WidgetPage'
import { BrowserLocale } from '../i18n/browserLocale'
import { noteRoutesReady } from '../otel/loadTimings'
import Auth from '../pages/Auth/Auth'
import Login from '../pages/Login'
import Logout from '../pages/Logout'
import Profile from '../pages/Profile'
import PublicRoute, { isPublicPath, PUBLIC_ROUTE_PATHS } from '../public/PublicPage'

import { PageParamsProvider } from './PageParamsContext'
import { type AppRoute, type DeniedRoute, RoutesContext, useRoutesContext } from './RoutesContext'

// The authenticated area is a single persistent shell (the `Layout` widget from
// config INIT) rendered as a pathless layout route; every content route is a
// CHILD that renders into the shell's <Outlet/>. Login/Auth/Logout sit outside it
// (no chrome). Logout is a static route on purpose: it's the recovery escape hatch,
// so it must resolve even when the snowplow-driven shell pages fail to render.
// Dynamic routes are inserted into the shell's children by registerRoutes.
//
// ONE ROUTER FOR THE APP'S LIFE. The router is built once from ROUTER_ROUTES, where the shell has a
// single `*` child: ShellRoutes, which serves the shell's children from this table through
// react-router's `useRoutes` (descendant routes). A route registered later changes only what that
// element matches; the shell, the Menu and Agentiko stay mounted. Before frontend 1.8.75 the router
// was rebuilt and `<RouterProvider key={routerVersion}>` remounted the whole tree on every
// registration, which put the landing's page request behind a full re-render.
// `routes` (the context) stays the whole logical table: the X5 spans match the TEMPLATED route
// against it (otel/route.ts), and it is what ShellRoutes serves.
//
// The PUBLIC pages (public/PublicPage.tsx) sit outside the shell too, for a stronger reason than
// chrome: the shell is what provides the signed-in transport, so a page rendered outside it reads
// anonymously and cannot reach the stored token at all. The whole `/public/…` space is theirs — a
// navigation or Builder route there would be a shell child, and a static segment outranks the
// public route's dynamic one, so it would pull a public address back into the signed-in shell.
// Both kinds are dropped (and said so) instead.
const SHELL_ROUTE_ID = 'shell'

/** The paths the app serves itself — no Builder's route may take one. */
const STATIC_PATHS = ['/login', '/auth', '/logout', '/profile', '/public', ...PUBLIC_ROUTE_PATHS, '*']

/** Drop shell routes that would take a public address, naming each one. */
const outsidePublicSpace = (routes: RouteObject[], source: string): RouteObject[] => routes.filter((route) => {
  if (!isPublicPath(route.path)) { return true }
  console.warn(`[routes] ignored the ${source} route "${route.path}": /public/… addresses belong to public pages, outside the signed-in shell.`)
  return false
})

const NO_ROUTES: RouteObject[] = []

/** The pages' routes: the shell's children in the live table. */
const usePageRoutes = (): RouteObject[] => {
  const { routes } = useRoutesContext()
  const shell = routes.find((route) => route.id === SHELL_ROUTE_ID) as NonIndexRouteObject | undefined
  return shell?.children ?? NO_ROUTES
}

/** The shell's children, served as descendant routes: re-matched whenever the table changes. */
const ShellRoutes = () => useRoutes(usePageRoutes())

/** The shell, which knows the open page's params: its drawers and dialogs sit above the routes that match them. */
const ShellElement = () => <PageParamsProvider routes={usePageRoutes()}><ShellRoute /></PageParamsProvider>

const defaultRoutes: RouteObject[] = [
  // Outside the signed-in shell, so the visitor's language is the browser's (i18n/browserLocale.tsx).
  { element: <BrowserLocale pageDrawsSwitch><Login /></BrowserLocale>, path: '/login' },
  { element: <BrowserLocale><Auth /></BrowserLocale>, path: '/auth' },
  { element: <BrowserLocale><Logout /></BrowserLocale>, path: '/logout' },
  ...PUBLIC_ROUTE_PATHS.map((path) => ({ element: <BrowserLocale pageDrawsSwitch><PublicRoute /></BrowserLocale>, path })),
  {
    children: [
      { element: <Profile />, path: '/profile' },
      // The builders' authoring surfaces are inserted HERE once the Builder CRs are read from the
      // cluster (builders/clusterBuilders.ts → the RoutesProvider effect below): one route per
      // Builder, at its `spec.route`, each the builder host (builders/host/builderRoutes.tsx) —
      // /portal-builder/compose, /blueprint-builder/compose, /controller-builder/compose. Shell
      // children like /profile rather than CR-driven widget pages: a builder is React (drag and drop,
      // a live graph, a multi-file draft with undo), and what IS configuration about it is its Builder
      // CR, not widgetData. Until the read answers, the `*` fallthrough shows a loading state rather
      // than a 404 (WidgetPage); if it fails, the sentence saying why. A Builder never takes a path
      // the shell serves itself, and the navigation's routes replace a builder route at the same path.
      { element: <WidgetPage />, path: '*' },
    ],
    element: <ShellElement />,
    id: SHELL_ROUTE_ID,
  },
]

/**
 * What the router is built from, once (App.tsx): the table above with the shell's children replaced
 * by ShellRoutes, which serves them, as the context's `routes` holds them at each render.
 */
export const ROUTER_ROUTES: RouteObject[] = defaultRoutes.map((route) => (route.id === SHELL_ROUTE_ID
  ? { ...(route as NonIndexRouteObject), children: [{ element: <ShellRoutes />, path: '*' }] }
  : route))

export const RoutesProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [routes, setRoutes] = useState<RouteObject[]>(defaultRoutes)
  const [menuRoutes, setMenuRoutes] = useState<AppRoute[]>([])
  const [deniedRoutes, setDeniedRoutes] = useState<DeniedRoute[]>([])
  const [landing, setLanding] = useState<string>()
  const [isLoading] = useState(false)

  const queryClient = useQueryClient()

  // The Builders arrive after sign-in, from the cluster. Subscribed to the REGISTRY OBJECT, which
  // changes only when the Builders do — never on a `loading` status. And the routes are replaced only
  // when the set of (id, path) they mount changes: a replaced route is a new route object, which
  // remounts the page it serves. A re-read with the same Builders reaches each page through
  // BuilderRouteHost instead.
  const registry = useSyncExternalStore(subscribeBuilders, currentBuilderRegistry)
  const mountedSignature = useRef('')
  useEffect(() => {
    const fresh = outsidePublicSpace(builderRoutes(STATIC_PATHS), 'Builder')
    const signature = builderRoutesSignature(fresh)
    if (signature === mountedSignature.current) { return }
    mountedSignature.current = signature
    setRoutes((prevRoutes) => {
      const shellIndex = prevRoutes.findIndex((route) => route.id === SHELL_ROUTE_ID)
      if (shellIndex === -1) { return prevRoutes }
      const shell = prevRoutes[shellIndex] as NonIndexRouteObject
      const children = shell.children ?? []
      const replaced = replaceBuilderRoutes(children, fresh)
      if (replaced === children) { return prevRoutes }
      const updatedRoutes = [...prevRoutes]
      updatedRoutes[shellIndex] = { ...shell, children: replaced }
      return updatedRoutes
    })
  }, [registry])

  // The Menu re-derives its `routes` array on every render (its buildNavModel
  // memo depends on a useQueries.combine output whose reference changes each
  // render), so this is called repeatedly with content-equal routes. Returning
  // the previous array reference when nothing actually changed prevents an
  // infinite render loop (setState → re-render → effect → setState → …).
  const updateMenuRoutes = useCallback((newRoutes: AppRoute[], denied?: DeniedRoute[], declared?: string) => {
    setLanding(declared)
    // Content-equal refusals keep the previous array, for the same reason as the routes below.
    if (denied) {
      setDeniedRoutes((prev) => (prev.length === denied.length && prev.every((route, index) => route.path === denied[index].path && route.title === denied[index].title) ? prev : denied))
    }
    setMenuRoutes((prev) => {
      const unchanged = prev.length === newRoutes.length
        && prev.every((route, index) =>
          route.path === newRoutes[index].path && route.resourceRefId === newRoutes[index].resourceRefId
          // The title is the page's name in the viewer's language: a language change re-labels the same routes.
          && route.title === newRoutes[index].title
          && route.group === newRoutes[index].group
          // The address can change under the same path: a ref snowplow could not check carries none, and
          // resolves once a retry succeeds (frontend#533).
          && route.endpoint === newRoutes[index].endpoint && route.resourceRef?.path === newRoutes[index].resourceRef?.path)
      return unchanged ? prev : newRoutes
    })
  }, [])

  const reloadRoutes = async () => {
    await queryClient.invalidateQueries({
      predicate: (query) => {
        // query.queryKey[0] is always 'widgets'
        // query.queryKey[1] is the URL (e.g. "http://localhost:30081/call?resource=routesloaders&apiVersion=widgets.templates.krateo.io/v1beta1&name=routes-loader&namespace=krateo-system")
        return (query.queryKey[1] as string).includes('resource=routes')
      },
    })
  }

  const registerRoutes = useCallback((newRoutes: RouteObject[]) => {
    // krateo.page.ready's routes_ready_ms: the navigation's routes are here (otel/loadTimings.ts).
    if (newRoutes.length > 0) { noteRoutesReady() }
    setRoutes((prevRoutes) => {
      const shellIndex = prevRoutes.findIndex((route) => route.id === SHELL_ROUTE_ID)
      if (shellIndex === -1) { return prevRoutes }

      // The shell is the pathless layout route (non-index: it has children).
      const shell = prevRoutes[shellIndex] as NonIndexRouteObject
      const children = shell.children ?? []
      // A path already served is kept — except a builder route, which the portal's own replaces;
      // the '*' catch-all stays last (mergeShellChildren).
      const mergedChildren = mergeShellChildren(children, outsidePublicSpace(newRoutes, 'navigation'))
      if (mergedChildren === children) { return prevRoutes }

      const updatedRoutes = [...prevRoutes]
      updatedRoutes[shellIndex] = { ...shell, children: mergedChildren }
      return updatedRoutes
    })
  }, [])

  return (
    <RoutesContext.Provider
      value={{
        deniedRoutes,
        isLoading,
        landing,
        menuRoutes,
        registerRoutes,
        reloadRoutes,
        routes,
        updateMenuRoutes,
      }}
    >
      {children}
    </RoutesContext.Provider>
  )
}
