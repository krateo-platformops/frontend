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

import { canonicalWidgetEndpoint } from '../hooks/widgetRequest'

import { useRenderChain } from './RenderChainContext'

export type PageDefaults = Readonly<Record<string, string>>

/** The frozen "no defaults" value: one object, so "nothing" never re-keys a query. */
export const EMPTY_PAGE_DEFAULTS: PageDefaults = Object.freeze({})

interface Entry {
  /** The endpoint of the widget that registered it: that widget's own read leaves it out (usePageDefaults). */
  readonly owner: string | undefined
  /** The endpoints from the page root down to the owner, which is the last (the registrant's render chain). */
  readonly chain: readonly string[]
  /**
   * The owner is not mounted at the moment: a read of its own or of a container changed and the renderer drew a loading state in its place.
   * The preset stays (see `useRegisterPageDefault`), so that the reads of the others do not change with it.
   */
  readonly retained: boolean
  readonly value: string
}

interface Registry {
  /** The endpoints of every widget that has held a registrant since the page opened. It only grows (usePageDefaults). */
  readonly containers: ReadonlySet<string>
  readonly entries: Readonly<Record<string, Entry>>
  /** `chain`: the endpoints from the page root down to the registrant itself, which is the last. */
  readonly register: (key: string, value: string, chain: readonly string[]) => void
  /** Take `key` back, if `owner` is the widget that stands for it. */
  readonly unregister: (key: string, owner: string | undefined) => void
  /** The owner is being unmounted: its preset stays, marked as retained. */
  readonly retain: (key: string, owner: string | undefined) => void
  /** `container` answered with these children: a retained preset of a widget it no longer holds goes. */
  readonly prune: (container: string, children: ReadonlySet<string>) => void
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
    setEntries((previous) => {
      const current = previous[key]
      return current?.value === value && current.owner === owner && !current.retained ? previous : Object.freeze({ ...previous, [key]: Object.freeze({ chain, owner, retained: false, value }) })
    })
  }, [])
  const without = (previous: Readonly<Record<string, Entry>>, drop: (key: string, entry: Entry) => boolean): Readonly<Record<string, Entry>> => {
    const kept = Object.entries(previous).filter(([key, entry]) => !drop(key, entry))
    if (kept.length === Object.keys(previous).length) { return previous }
    return kept.length ? Object.freeze(Object.fromEntries(kept)) : EMPTY_ENTRIES
  }
  // An entry another widget took over is not the leaver's to remove: only its owner takes a preset back.
  const unregister = useCallback((key: string, owner: string | undefined) => {
    setEntries((previous) => without(previous, (entryKey, entry) => entryKey === key && entry.owner === owner))
  }, [])
  const retain = useCallback((key: string, owner: string | undefined) => {
    setEntries((previous) => {
      const current = previous[key]
      return !current || current.owner !== owner || current.retained ? previous : Object.freeze({ ...previous, [key]: Object.freeze({ ...current, retained: true }) })
    })
  }, [])
  const prune = useCallback((container: string, children: ReadonlySet<string>) => {
    setEntries((previous) => without(previous, (_key, entry) => {
      const at = entry.chain.indexOf(container)
      return entry.retained && at !== -1 && at + 1 < entry.chain.length && !children.has(canonicalWidgetEndpoint(entry.chain[at + 1]))
    }))
  }, [])
  const value = useMemo<Registry>(() => ({ containers, entries, prune, register, retain, unregister }), [containers, entries, prune, register, retain, unregister])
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
 * Stand for `key=value` on this page while the widget is mounted, on behalf of the widget being rendered (the innermost
 * endpoint of the render chain). Its own read and those of its containers do not carry it (usePageDefaults).
 *
 * A preset is NOT taken back because the widget is unmounted. A widget goes when a read of its own or of a container changes
 * (the renderer draws a loading state in its place), and a preset that went with it changed the reads of the others, which went
 * the same way in turn: two defaulted Selects under one container unmounted each other without end, a read begun and cancelled
 * at each turn. So an unmounted widget's preset stays, marked retained, and goes when
 *   - the widget is drawn again and stands for another value, or for none (`value` undefined: the address now carries the
 *     parameter, or the answer has no preset): `key` is given and `value` undefined takes it back;
 *   - another widget stands for the same key;
 *   - the container answers without the widget (usePruneRetainedDefaults);
 *   - the page changes (the registry is the page root's).
 * `key` undefined registers nothing and takes nothing.
 */
export const useRegisterPageDefault = (key: string | undefined, value: string | undefined): void => {
  const registry = useContext(PageDefaultsContext)
  const chain = useRenderChain()
  const owner = chain.at(-1)
  const register = registry?.register
  const unregister = registry?.unregister
  const retain = registry?.retain
  // Whether the component is being unmounted (cleanups of its effects run in order: this one first), as opposed to its
  // effect running again for another key or value.
  const leaving = useRef(false)
  useEffect(() => {
    leaving.current = false
    return () => { leaving.current = true }
  }, [])
  useEffect(() => {
    if (!register || !unregister || !retain || !key) { return undefined }
    if (value === undefined) {
      unregister(key, owner)
      return undefined
    }
    register(key, value, chain)
    return () => {
      if (leaving.current) {
        retain(key, owner)
      } else {
        unregister(key, owner)
      }
    }
  }, [register, unregister, retain, key, value, chain, owner])
}

/**
 * A container that has its answer says which widgets it holds: a retained preset of a widget below it that it no longer
 * holds goes (the page changed under the person, not the widget being reloaded).
 */
export const usePruneRetainedDefaults = (endpoint: string, children: readonly string[] | undefined): void => {
  const prune = useContext(PageDefaultsContext)?.prune
  const signature = children === undefined ? undefined : children.map(canonicalWidgetEndpoint).join('\n')
  useEffect(() => {
    if (!prune || signature === undefined) { return }
    prune(endpoint, new Set(signature ? signature.split('\n') : []))
  }, [prune, endpoint, signature])
}
