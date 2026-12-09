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
import { createContext, type ReactNode, useCallback, useContext, useEffect, useMemo, useState } from 'react'

export type PageDefaults = Readonly<Record<string, string>>

/** The frozen "no defaults" value: one object, so "nothing" never re-keys a query. */
export const EMPTY_PAGE_DEFAULTS: PageDefaults = Object.freeze({})

interface Registry {
  readonly defaults: PageDefaults
  readonly register: (key: string, value: string) => void
  readonly unregister: (key: string) => void
}

const PageDefaultsContext = createContext<Registry | null>(null)

/** Provides no registry: a drawer's widgets neither read nor feed the page's defaults. */
export const PageDefaultsReset = ({ children }: { children: ReactNode }) => (
  <PageDefaultsContext.Provider value={null}>{children}</PageDefaultsContext.Provider>
)

export const PageDefaultsProvider = ({ children }: { children: ReactNode }) => {
  const [defaults, setDefaults] = useState<PageDefaults>(EMPTY_PAGE_DEFAULTS)
  // The SAME object back when nothing changes: registering a value twice, or unregistering what is not
  // there, is not a render, so it cannot become a refetch, let alone a loop.
  const register = useCallback((key: string, value: string) => {
    setDefaults((previous) => (previous[key] === value ? previous : Object.freeze({ ...previous, [key]: value })))
  }, [])
  const unregister = useCallback((key: string) => {
    setDefaults((previous) => {
      if (!(key in previous)) { return previous }
      const { [key]: _removed, ...rest } = previous
      return Object.keys(rest).length ? Object.freeze(rest) : EMPTY_PAGE_DEFAULTS
    })
  }, [])
  const value = useMemo<Registry>(() => ({ defaults, register, unregister }), [defaults, register, unregister])
  return <PageDefaultsContext.Provider value={value}>{children}</PageDefaultsContext.Provider>
}

/** The page's defaults for this widget: empty (the frozen singleton) outside a page root and on every page with none. */
export const usePageDefaults = (): PageDefaults => useContext(PageDefaultsContext)?.defaults ?? EMPTY_PAGE_DEFAULTS

/**
 * Stand for `key=value` on this page while mounted. A `key` of undefined registers nothing, and
 * unregisters what an earlier render registered (the address gained the param, or the default went).
 */
export const useRegisterPageDefault = (key: string | undefined, value: string | undefined): void => {
  const registry = useContext(PageDefaultsContext)
  const register = registry?.register
  const unregister = registry?.unregister
  useEffect(() => {
    if (!register || !unregister || !key || value === undefined) { return undefined }
    register(key, value)
    return () => { unregister(key) }
  }, [register, unregister, key, value])
}
