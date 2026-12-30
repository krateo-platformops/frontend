/**
 * `hideWhenEmpty` on a container (Card, Flex, Row): the container takes itself away when every child it lists has nothing to show.
 *
 * A child does not know that its parent asks, so the report goes the other way round. Each child a container mounts through RefChild
 * says what it is: `loading` (its own answer is not there yet), `empty` (it drew nothing: hidden by its own data, denied, or a widget
 * that took itself away) or `shown` (it drew something, an error or a failed part included). A container with `hideWhenEmpty` reads
 * those and decides:
 *   - every child empty     -> the container is not there;
 *   - any child shown       -> the container is drawn;
 *   - anything else         -> undecided (a child is still loading). Undecided is drawn, with the skeletons of its children, as every
 *                              container is: a loading child is never read as empty, and a page is never blank while it loads or when
 *                              the store is down. Once decided, the last decision stays while a new read is under way, so a refresh does
 *                              not make the container jump back and forth.
 * An unread part is a `shown` child: it draws its own "could not be read" line, so a container never hides a failure.
 *
 * The children stay mounted while the container is undecided or empty (they have to be, to load and to report), the container's
 * own element is only not displayed. Only the children a container lists in `items` count: its header, cover and extra widgets do not.
 */
import { createContext, useCallback, useContext, useId, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'

export type ChildState = 'empty' | 'loading' | 'shown'

export type ChildRegistry = {
  remove: (id: string) => void
  set: (id: string, state: ChildState) => void
  subscribe: (listener: () => void) => () => void
  /** What the container should do, given how many children it mounts. */
  verdict: (expected: number) => ChildState
}

export const createRegistry = (): ChildRegistry => {
  const states = new Map<string, ChildState>()
  const listeners = new Set<() => void>()
  const notify = () => {
    listeners.forEach((listener) => { listener() })
  }
  return {
    remove: (id) => { if (states.delete(id)) { notify() } },
    set: (id, state) => {
      if (states.get(id) === state) { return }
      states.set(id, state)
      notify()
    },
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    verdict: (expected) => {
      if (expected <= 0) { return 'empty' }
      const all = [...states.values()]
      if (all.some((state) => state === 'shown')) { return 'shown' }
      // a child that has not reported yet is a child that has not mounted yet: not empty
      if (all.length < expected || all.some((state) => state === 'loading')) { return 'loading' }
      return 'empty'
    },
  }
}

/** What a widget says about ITSELF to the renderer that mounted it (undefined: nothing special, the renderer's own reading stands). */
export const OwnStateContext = createContext<((state: ChildState | undefined) => void) | null>(null)

/** A widget whose own data leave it with nothing to draw (a Paragraph with no text, a Listy with no items) says so here. */
export const useOwnState = (state: ChildState | undefined): void => {
  const set = useContext(OwnStateContext)
  useLayoutEffect(() => {
    set?.(state)
    return () => { set?.(undefined) }
  }, [set, state])
}

/** Wraps a rendered widget: reports `state` (or what the widget says about itself) to `onState`. */
export const StateReport = ({ children, onState, state }: { children: ReactNode; onState?: (state: ChildState) => void; state: ChildState }) => {
  const [own, setOwn] = useState<ChildState | undefined>(undefined)
  // Also kept in a ref: a child's effects run before this one in the same commit, and `own` is only there at the next render. Without it
  // the first report of a loading widget was `shown`, which a container that decides (and a `quiet` one above all) kept.
  const latest = useRef<ChildState | undefined>(undefined)
  const set = useCallback((next: ChildState | undefined) => {
    latest.current = next
    setOwn(next)
  }, [])
  useLayoutEffect(() => { onState?.(latest.current ?? state) }, [onState, own, state])
  return <OwnStateContext.Provider value={set}>{children}</OwnStateContext.Provider>
}

/** One return point of the renderer that overrides its default reading (loading, hidden). */
export const OwnState = ({ children, state }: { children?: ReactNode; state: ChildState }) => {
  useOwnState(state)
  return children ?? null
}

/**
 * For RefChild: reports one child's state to the container that passed its registry, and takes it back when the child goes.
 * The registry is passed to the child, not provided to everything below the container: the container's header and cover widgets, and the
 * grandchildren, are not the container's children and must not decide whether it shows.
 */
export const useChildReporter = (registry: ChildRegistry | undefined): ((state: ChildState) => void) | undefined => {
  const id = useId()
  useLayoutEffect(() => () => { registry?.remove(id) }, [registry, id])
  return useMemo(() => (registry ? (state: ChildState) => { registry.set(id, state) } : undefined), [registry, id])
}

/**
 * The container's side. `expected` is how many children it mounts through RefChild. Returns the registry to pass to them and what to do:
 * `empty` (not displayed) or `shown` (displayed, skeletons included). The container also reports its own state upward (its parent may be
 * asking the same question): `loading` until the first decision, then the decision.
 */
export const useHideWhenEmpty = (enabled: boolean, expected: number, quiet = false): { registry: ChildRegistry; verdict: ChildState } => {
  const registry = useMemo(createRegistry, [])
  const now = useSyncExternalStore(registry.subscribe, () => registry.verdict(expected), () => 'loading' as const)
  const decided = useRef<ChildState | undefined>(undefined)
  if (now !== 'loading') { decided.current = now }
  // the last decision stays while a child loads again; before any decision the container is drawn, except a `quiet` one (only some
  // entries decide, the others are headings): nothing of it is shown before one of the deciding entries has something.
  const verdict: ChildState = now !== 'loading' ? now : (decided.current ?? (quiet ? 'empty' : 'shown'))
  useOwnState(enabled ? (decided.current ?? 'loading') : undefined)
  return { registry, verdict }
}

/** The container's element: drawn (layout-neutral) unless every child is known to be empty, then present but not displayed. */
export const HideWhenEmptyFrame = ({ children, enabled, verdict }: { children: ReactNode; enabled: boolean; verdict: ChildState }) => {
  if (!enabled) { return children }
  return (
    <div data-hide-when-empty={verdict === 'empty' ? 'hidden' : 'shown'} style={{ display: verdict === 'empty' ? 'none' : 'contents' }}>
      {children}
    </div>
  )
}
