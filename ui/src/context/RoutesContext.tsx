/**
 * The routes CONTEXT: its shape, the hook that reads it, and `createRoute` (a navigation route →
 * the WidgetPage that renders it). Deliberately a leaf: widgets (the Menu) and the hooks they use
 * (useHandleActions) import it, and so a public page does. The route TABLE — the shell, the sign-in
 * pages, the Builders — and the provider that owns it live in context/RoutesProvider.tsx, which only
 * the app root imports; keeping them here put the whole signed-in shell (Agentiko, Notifications, the
 * Builders, each reading the stored token) on every widget's import graph.
 */
import { createContext, useContext } from 'react'
import { useParams, type RouteObject } from 'react-router'

import WidgetPage from '../components/WidgetPage'
import type { ResourceRef } from '../types/Widget'

import { normalizeRouteParameters } from './routePath'

export interface AppRoute {
  path: string
  resourceRefId: string
  resourceRef?: ResourceRef
  /** Resolved content endpoint — legacy resourceRef path or the convention
   * `flexes/page-<slug>` (see navModel.resolveContentEndpoint). Drives the
   * param-capable registered React-Router route. */
  endpoint?: string
  /** Browser-tab title for this route (e.g. the nav label); set via useDocumentTitle. */
  title?: string
  /** The sidebar section the entry sits under (`krateo.io/nav-group`); the palette says it under the page's name. */
  group?: string
}

/** A page that exists but whose root this identity may not read: its address (a template, `{name}` for a parameter) and its label. */
export interface DeniedRoute {
  path: string
  title: string
}

export interface RoutesContextType {
  menuRoutes: AppRoute[]
  /** The pages the identity was refused, for the message that says so instead of "not found". */
  deniedRoutes: DeniedRoute[]
  /** Where `/` opens when the navigation declares it (a page's `krateo.io/nav-home`), as the Menu reads it. */
  landing?: string
  /** The whole route table, the shell's children included. The router is built once and serves the
   * shell's children from here (descendant routes, RoutesProvider.tsx), so a change re-matches the
   * page and remounts nothing above it. */
  routes: RouteObject[]
  isLoading: boolean
  updateMenuRoutes: (newRoutes: AppRoute[], denied?: DeniedRoute[], landing?: string) => void
  registerRoutes: (routes: RouteObject[]) => void
  reloadRoutes: () => Promise<void>
}

export const RoutesContext = createContext<RoutesContextType | undefined>(undefined)

/**
 * Substitutes template parameters in an endpoint string with actual values
 *
 * Example:
 * routerParams: { name: "pino", namespace: "gino" }
 * endpoint: '/call?resource=collections&apiVersion=templates.krateo.io/v1alpha1&name={name}&namespace={namespace}'
 * returns: '/call?resource=collections&apiVersion=templates.krateo.io/v1alpha1&name=pino&namespace=gino'
 */
const substituteEndpointParams = (endpoint: string, routerParams: Record<string, string>): string => {
  const decoded = decodeURIComponent(endpoint)

  const substituted = decoded.replace(/\{([^}]+)\}/g, (match, paramName: string) => {
    const paramValue = routerParams[paramName]
    return paramValue !== undefined ? paramValue : match
  })

  try {
    const url = new URL(substituted, window.location.origin)
    url.search = new URLSearchParams(url.searchParams).toString()
    return url.pathname + url.search
  } catch {
    return substituted
  }
}

/** The route objects `createRoute` made: the navigation's pages, as opposed to the pages the app
 * serves itself (sign-in, profile, public pages, Builders). Registered navigation routes are never
 * removed from the table, so whether such a page is still the person's is read from `menuRoutes`. */
const navigationRoutes = new WeakSet<object>()

/** Whether a route of the table is a navigation page (made by `createRoute`). */
export const isNavigationRoute = (route: object): boolean => navigationRoutes.has(route)

export function createRoute({ endpoint, path }: { endpoint: string; path: string }) {
  const reactRouterPath = normalizeRouteParameters(path)

  const route = {
    Component: () => {
      const routerParams = useParams()
      const widgetEndpoint = substituteEndpointParams(endpoint, routerParams as Record<string, string>)
      return <WidgetPage defaultWidgetEndpoint={widgetEndpoint} />
    },
    path: reactRouterPath,
  }
  navigationRoutes.add(route)
  return route
}

export const useRoutesContext = () => {
  const context = useContext(RoutesContext)

  if (!context) {
    throw new Error('useRoutesContext must be used within RoutesProvider')
  }

  return context
}
