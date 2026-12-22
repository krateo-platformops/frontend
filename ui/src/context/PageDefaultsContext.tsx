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
  /** The endpoints of every widget that has held a registrant since the page opened. It only grows (usePageDefaults). */
  readonly containers: ReadonlySet<string>
  readonly entries: Readonly<Record<string, Entry>>
  /** `chain`: the endpoints from the page root down to the registrant itself, which is the last. */
  readonly register: (key: string, value: string, chain: readonly string[]) => void
  readonly unregister: (key: string) => void
}

const EMPTY_ENTRIES: Readonly<Record<string, Entry>> = Object.freeze({})
const NO_CONTAINERS: ReadonlySet<string> = new Set()

const PageDefaultsContext = createContext<Registry | null>(null)

/** Provides no registry: a drawer's widgets neither read nor feed the page's defaults. */
export const PageDefaultsReset = ({ children }: { children: ReactNode }) => (
  <PageDefaultsContext.Provider value={null}>{children}</PageDefaultsContext.Provider>
)

export const PageDefaultsProvider = ({ children }: { children: ReactNode }) => {
  const [entries, setEntries] = useState<Readonly<Record<string, Entry>>>(EMPTY_ENTRIES)
  const [containers, setContainers] = useState<ReadonlySet<string>>(NO_CONTAINERS)
  // The SAME object back when nothing changes: registering a value twice, or unregistering what is not
  // there, is not a render, so it cannot become a refetch, let alone a loop.
  const register = useCallback((key: string, value: string, chain: readonly string[]) => {
    const owner = chain.at(-1)
    const above = chain.slice(0, -1)
    setContainers((previous) => (above.every((endpoint) => previous.has(endpoint)) ? previous : new Set([...previous, ...above])))
    setEntries((previous) => (previous[key]?.value === value && previous[key].owner === owner ? previous : Object.freeze({ ...previous, [key]: Object.freeze({ owner, value }) })))
  }, [])
  const unregister = useCallback((key: string) => {
    setEntries((previous) => {
      if (!(key in previous)) { return previous }
      const { [key]: _removed, ...rest } = previous
      return Object.keys(rest).length ? Object.freeze(rest) : EMPTY_ENTRIES
    })
  }, [])
  const value = useMemo<Registry>(() => ({ containers, entries, register, unregister }), [containers, entries, register, unregister])
  return <PageDefaultsContext.Provider value={value}>{children}</PageDefaultsContext.Provider>
}

/**
 * The page's defaults as the widget reading `endpoint` sees them: every registered default, with two exceptions.
 *
 * - THE REGISTRANT does not see its own. A widget's default came from its own read, so feeding it back into that
 *   read is circular. It does see the others' (a cascading Select).
 * - A CONTAINER of a registrant sees none. A widget is on the page because the reads above it answered. A new key
 *   for one of those reads makes the container show its loading state, which unmounts the registrant, which takes
 *   its default back; the key reverts, the container draws again from the cache, the registrant registers again,
 *   and so on: a turn is shorter than an answer, so it never ends (it froze the browser). A container of ONE
 *   registrant must not see another's either: two of them in sibling containers would unmount each other in turn.
 *   And a container stays one while the page is open, or it would change its key each time its registrant came
 *   and went. What a container shows for an absent parameter is its own answer's business, as for a page with no
 *   defaulted Select; the widgets beside and inside it read with the default.
 *
 * Empty (the frozen singleton) outside a page root and on every page with none.
 */
export const usePageDefaults = (endpoint?: string): PageDefaults => {
  const registry = useContext(PageDefaultsContext)
  const entries = registry?.entries ?? EMPTY_ENTRIES
  const isContainer = endpoint !== undefined && !!registry?.containers.has(endpoint)
  return useMemo(() => {
    if (isContainer) { return EMPTY_PAGE_DEFAULTS }
    const visible = Object.entries(entries).filter(([, entry]) => entry.owner === undefined || entry.owner !== endpoint)
    return visible.length ? Object.freeze(Object.fromEntries(visible.map(([key, entry]) => [key, entry.value]))) : EMPTY_PAGE_DEFAULTS
  }, [entries, endpoint, isContainer])
}

/**
 * Stand for `key=value` on this page while mounted, on behalf of the widget being rendered (the innermost
 * endpoint of the render chain). Its own read and those of its containers do not carry it (usePageDefaults). A `key` of undefined registers nothing,
 * and unregisters what an earlier render registered (the address gained the param, or the default went).
 */
export const useRegisterPageDefault = (key: string | undefined, value: string | undefined): void => {
  const registry = useContext(PageDefaultsContext)
  const chain = useRenderChain()
  const register = registry?.register
  const unregister = registry?.unregister
  useEffect(() => {
    if (!register || !unregister || !key || value === undefined) { return undefined }
    register(key, value, chain)
    return () => { unregister(key) }
  }, [register, unregister, key, value, chain])
}
