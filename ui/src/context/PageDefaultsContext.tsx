/**
 * The page's DEFAULT EXTRAS: values a widget on the page stands for when the address does not carry
 * them. A URL-bound Select with a `defaultValue` (widgets/Select) shows that value while its
 * `?<queryParam>=` is absent, and registers it here, so every widget on the page reads with
 * `<queryParam>=<defaultValue>` in its extras exactly as if the address carried it. The default is
 * never written into the address: a clean URL stays clean until the person picks.
 *
 * One registry per page root (PageRootProvider mounts it), so another page's, or a drawer's, Select
 * cannot leak a default into this page (a drawer resets it, DrawerProvider). It sits UNDER the query
 * string: a key the address carries wins (hooks/useWidgetQuery buildExtrasParam).
 *
 * Empty for every page with no defaulted Select, and then the extras string of every widget, which is
 * its react-query key and its L1 cache cell key, is byte-identical to what it was before this existed.
 */
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'

import { useRenderChain } from './RenderChainContext'

export type PageDefaults = Readonly<Record<string, string>>

/** The frozen "no defaults" value: one object, so "nothing" never re-keys a query. */
export const EMPTY_PAGE_DEFAULTS: PageDefaults = Object.freeze({})

interface Entry {
  /** The endpoint of the widget that registered it: that widget's own read leaves it out (usePageDefaults). */
  readonly owner: string | undefined
  readonly value: string
}

interface Registry {
  readonly entries: Readonly<Record<string, Entry>>
  readonly register: (key: string, value: string, owner: string | undefined) => void
  readonly unregister: (key: string) => void
}

const EMPTY_ENTRIES: Readonly<Record<string, Entry>> = Object.freeze({})

const PageDefaultsContext = createContext<Registry | null>(null)

/** Provides no registry: a drawer's widgets neither read nor feed the page's defaults. */
export const PageDefaultsReset = ({ children }: { children: ReactNode }) => (
  <PageDefaultsContext.Provider value={null}>{children}</PageDefaultsContext.Provider>
)

export const PageDefaultsProvider = ({ children }: { children: ReactNode }) => {
  const [entries, setEntries] = useState<Readonly<Record<string, Entry>>>(EMPTY_ENTRIES)
  // The SAME object back when nothing changes: registering a value twice, or unregistering what is not
  // there, is not a render, so it cannot become a refetch, let alone a loop.
  const register = useCallback((key: string, value: string, owner: string | undefined) => {
    setEntries((previous) => (previous[key]?.value === value && previous[key].owner === owner ? previous : Object.freeze({ ...previous, [key]: Object.freeze({ owner, value }) })))
  }, [])
  const unregister = useCallback((key: string) => {
    setEntries((previous) => {
      if (!(key in previous)) { return previous }
      const { [key]: _removed, ...rest } = previous
      return Object.keys(rest).length ? Object.freeze(rest) : EMPTY_ENTRIES
    })
  }, [])
  const value = useMemo<Registry>(() => ({ entries, register, unregister }), [entries, register, unregister])
  return <PageDefaultsContext.Provider value={value}>{children}</PageDefaultsContext.Provider>
}

/**
 * The page's defaults as the widget reading `endpoint` sees them: every registered default EXCEPT the ones
 * that same widget registered. A widget's default came from its own read, so feeding it back into that
 * read is circular: registering would re-key the widget's own query, the renderer would show its loading
 * state, the widget would unmount and unregister, the key would revert, and so on. Every other widget
 * (a cascading Select included) reads with it.
 * Empty (the frozen singleton) outside a page root and on every page with none.
 */
export const usePageDefaults = (endpoint?: string): PageDefaults => {
  const entries = useContext(PageDefaultsContext)?.entries ?? EMPTY_ENTRIES
  return useMemo(() => {
    const visible = Object.entries(entries).filter(([, entry]) => entry.owner === undefined || entry.owner !== endpoint)
    return visible.length ? Object.freeze(Object.fromEntries(visible.map(([key, entry]) => [key, entry.value]))) : EMPTY_PAGE_DEFAULTS
  }, [entries, endpoint])
}

/**
 * Stand for `key=value` on this page, on behalf of the widget being rendered (the innermost endpoint of the
 * render chain), whose own read does not carry it. A `key` of undefined registers nothing, and unregisters what
 * an earlier render registered (the address gained the param, or the default went).
 *
 * THE DEFAULT OUTLIVES THE WIDGET'S MOUNT. The containers above the registrant read with the default too, so
 * registering gives them a new key and, with no answer for it yet, they draw their loading state and unmount the
 * registrant. If its unmount took the default back, the key would revert, the page would draw again, the widget
 * would register again, and so on without end. The default stays while the page is open (the registry is the
 * page root's, so it goes with the page) and leaves only when the address sets the param or the default changes.
 */
export const useRegisterPageDefault = (key: string | undefined, value: string | undefined): void => {
  const registry = useContext(PageDefaultsContext)
  const owner = useRenderChain().at(-1)
  const register = registry?.register
  const unregister = registry?.unregister
  const held = useRef<string | undefined>(undefined)
  useEffect(() => {
    if (!register || !unregister) { return }
    if (!key || value === undefined) {
      if (held.current !== undefined) { unregister(held.current) }
      held.current = undefined

      return
    }
    if (held.current !== undefined && held.current !== key) { unregister(held.current) }
    register(key, value, owner)
    held.current = key
  }, [register, unregister, key, value, owner])
}
