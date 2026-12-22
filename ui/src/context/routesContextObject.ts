/**
 * The routes context OBJECT and its types, in a module that imports no component. WidgetStates (reached from
 * WidgetRenderer) reads the context to know where the app's pages are; RoutesContext.tsx (createRoute, which renders
 * WidgetPage and so WidgetRenderer) re-exports everything here. Keeping the object apart is what stops the cycle
 * WidgetStates > RoutesContext > WidgetPage > WidgetRenderer > WidgetStates (scripts: widgetStatesImports.test.ts).
 */
import { createContext } from 'react'
import type { RouteObject } from 'react-router'

import type { ResourceRef } from '../types/Widget'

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
  /** One sentence on what the page is (`krateo.io/nav-description`); the palette says it under the page's name. */
  description?: string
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
