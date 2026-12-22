import { createContext, useSyncExternalStore } from 'react'

/**
 * The tab the page's Tabs widget has open, as the names a tab goes by (lower-cased: its stable `key`, its label, its
 * resource), so a control that sits ABOVE the Tabs can tell which tab it is on without the tab being part of any
 * request: the tab is page state, kept out of the widget extras so that switching tabs refetches nothing (useWidgetQuery),
 * and the address is kept in step with `history.replaceState`, which no component hears. The Tabs publishes here when it
 * mounts, when a tab is chosen, and clears it when it goes. One per page: the last Tabs to publish is the page's.
 *
 * A module-level store, read through useSyncExternalStore: a control subscribes without a provider, so it works wherever it
 * is mounted (a header row, a Flex above the Tabs), and a change re-renders only the controls that read it.
 */
let open: readonly string[] | null = null
let owner: string | null = null
const listeners = new Set<() => void>()

/** Who is inside a Tabs: a Tabs that finds one above it (a tab body holding tabs of its own) stays silent, so only the outermost speaks for the page. */
export const InsideTabs = createContext(false)

/**
 * `by` is the Tabs speaking. Naming no tabs clears the store only when `by` is the one who published: two Tabs side by side on
 * a page do not clear each other's.
 */
export const publishOpenTab = (by: string, names: readonly string[] | null): void => {
  if (names === null && owner !== by) { return }
  owner = names === null ? null : by
  if (open === names || (open && names && open.length === names.length && open.every((name, index) => name === names[index]))) { return }
  open = names
  listeners.forEach((listener) => { listener() })
}

const subscribe = (listener: () => void): (() => void) => {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/** The names of the open tab, or null when the page has no Tabs (or it has not mounted yet). */
export const useOpenTab = (): readonly string[] | null => useSyncExternalStore(subscribe, () => open, () => null)

/** Is the open tab one of `listed`? Compared lower-cased, by any name the tab goes by. Nothing listed, or no tab open: no. */
export const isOpenTabListed = (names: readonly string[] | null, listed: readonly string[] | undefined): boolean => {
  if (!names || !listed?.length) { return false }
  const wanted = new Set(listed.map((entry) => entry.trim().toLowerCase()).filter(Boolean))
  return names.some((name) => wanted.has(name))
}
