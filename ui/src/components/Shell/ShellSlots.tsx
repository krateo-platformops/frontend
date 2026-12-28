import { createContext, useContext, type ReactNode } from 'react'

/**
 * Engine-owned slots projected into the root `Layout` widget when it acts as the
 * app shell (loaded via config `INIT`). The Layout widget renders a child widget
 * for any region that names a `resourceRefId`; for regions the shell CR leaves
 * unset it falls back to these slots:
 *  - `content` — the React Router `<Outlet/>` (the routed page);
 *  - `header` — the interactive app chrome (breadcrumb + theme/notifications/user),
 *    which is client-state-driven, not server data.
 *
 * Passing them through context keeps the Layout widget pure antd — it imports
 * neither the router nor the chrome components; the Shell layout route supplies
 * both.
 */
export interface ShellSlots {
  content?: ReactNode
  header?: ReactNode
  /** Instrument-console eyebrow pinned to the TOP of the Sider, above the nav. */
  siderHeader?: ReactNode
  /** Wraps the Sider's brand header (the logo widget) in the shell's link home. A function, so the
   * router-free Layout never imports the router: the shell, which has one, supplies the link. */
  siderBrand?: (brand: ReactNode) => ReactNode
  /** The user block (a button opening the account menu) pinned to the bottom of the Sider. */
  siderFooter?: ReactNode
  /** Changes on every navigation (the routed pathname). On a phone the Sider is a drawer over the
   * page, and picking a page from it has to close it; this is how the router-free Layout learns
   * that a navigation happened. */
  routeKey?: string
}

const ShellSlotsContext = createContext<ShellSlots>({})

export const ShellSlotsProvider = ShellSlotsContext.Provider

export const useShellSlots = (): ShellSlots => useContext(ShellSlotsContext)

/**
 * The /call endpoint of the widget the app-shell Layout declares for the header's context slot
 * (`headerContext` in the Layout's widgetData, resolved from its resourcesRefs). The Layout provides
 * it to its subtree; the shell's HeaderContext (in the header, and at the top of the navigation
 * drawer below `md`) renders the widget it names. Undefined when the Layout declares none: nothing
 * renders there, and no endpoint is built from code.
 */
const HeaderContextEndpointContext = createContext<string | undefined>(undefined)

export const HeaderContextEndpointProvider = HeaderContextEndpointContext.Provider

export const useHeaderContextEndpoint = (): string | undefined => useContext(HeaderContextEndpointContext)

/** True while the header is too narrow for words: search and Agentiko are icons, so they name themselves by a tooltip and an accessible name. */
const HeaderIconsContext = createContext(false)
export const HeaderIconsProvider = HeaderIconsContext.Provider
export const useHeaderIcons = (): boolean => useContext(HeaderIconsContext)
