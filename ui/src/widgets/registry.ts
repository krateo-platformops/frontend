import type { WidgetModule } from './widget-module'

/**
 * Leaf registry: a plain `kind → WidgetModule` map plus accessors. This module
 * imports NOTHING heavy, so `WidgetRenderer` can depend on it without a cycle.
 *
 * Population happens in `./load` (the eager glob lives there, outside the
 * render cycle). `./load` is imported once at app bootstrap (`App.tsx`).
 */
const registry = new Map<string, WidgetModule>()

export const registerWidget = (module: WidgetModule): void => {
  registry.set(module.kind, module)
}

/** Resolve any registered module — antd widgets AND structural kinds (used by WidgetRenderer). */
export const getWidgetModule = (kind: string): WidgetModule | undefined => registry.get(kind)

/** Start loading the code of the widget a `/call?resource=<plural>` read is for, when that widget is code-split; any other resource does nothing. */
export const preloadWidgetForResource = (resource: string): void => {
  for (const [kind, module] of registry) {
    if (module.preload && `${kind.toLowerCase()}s` === resource) { module.preload() }
  }
}

/** The antd-mapped widget set — excludes structural navigation/routing kinds. */
export const getWidgetRegistry = (): Record<string, WidgetModule> =>
  Object.fromEntries([...registry].filter(([, module]) => !module.structural))

/** Structural (non-antd) kinds — currently none (Page/Route/RoutesLoader/NavMenu
 * removed: routing is data, the sidebar Menu's inline items are the route source).
 * The hook is kept so a future non-antd kind can opt out of the antd registry. */
export const getStructuralRegistry = (): Record<string, WidgetModule> =>
  Object.fromEntries([...registry].filter(([, module]) => module.structural))
