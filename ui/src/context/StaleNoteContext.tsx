/**
 * One line per page for the parts that may be out of date (components/WidgetRenderer/StaleServeNote).
 *
 * A part whose answer says so (hooks/widgetRequest `saysMayBeOld`) REPORTS itself to the scope it is drawn in and carries only a small mark; the scope says it
 * once, at the top of its content, with one "Try again" that reads every reported part again. A page, a drawer and a window are each a
 * scope of their own. The portal's frame (its header and menu) is a scope too, but has no line: the page on screen says it in its own
 * line, and where no page is on screen (an unknown address, a builder) the shell says it at the top of the content (`FrameStaleLine`).
 * A part with no scope around it says it under itself.
 *
 * THE MARKS. A card and the page header speak for what is in them: one dot in their title row, whose name lists the parts
 * (`useStaleGroup`). Only a part outside both carries a dot of its own.
 */
import { createContext, type ReactNode, type RefObject, useContext, useLayoutEffect, useMemo, useRef, useSyncExternalStore } from 'react'

import { StaleLine } from '../components/WidgetRenderer/StaleLine'
import { useTranslation } from '../i18n'

type Retry = () => unknown

interface Snapshot {
  /** How many parts are reported. */
  readonly count: number
  /** A page says what this scope reports (the frame's only). */
  readonly spokenFor: boolean
}

interface StaleScope {
  readonly claim: () => () => void
  /** `silent`: takes no reports. `frame`: the line is the page's, and its parts carry no mark. */
  readonly kind: 'content' | 'frame' | 'silent'
  readonly report: (part: string, retry: Retry) => () => void
  readonly retryAll: () => Promise<unknown>
  readonly snapshot: () => Snapshot
  readonly subscribe: (listener: () => void) => () => void
}

const NOTHING: Snapshot = { count: 0, spokenFor: false }

const createScope = (kind: StaleScope['kind']): StaleScope => {
  // By part, not by place: a widget drawn twice has one answer, and is read once.
  const parts = new Map<string, Retry[]>()
  const listeners = new Set<() => void>()
  let claims = 0
  let snapshot = NOTHING
  const emit = () => {
    snapshot = { count: parts.size, spokenFor: claims > 0 }
    listeners.forEach((listener) => { listener() })
  }
  return {
    claim: () => {
      claims += 1
      emit()
      return () => {
        claims -= 1
        emit()
      }
    },
    kind,
    report: (part, retry) => {
      parts.set(part, [...(parts.get(part) ?? []), retry])
      emit()
      return () => {
        const left = (parts.get(part) ?? []).filter((other) => other !== retry)
        if (left.length > 0) {
          parts.set(part, left)
        } else {
          parts.delete(part)
        }
        emit()
      }
    },
    retryAll: () => Promise.allSettled([...parts.values()].map(([retry]) => retry())),
    snapshot: () => snapshot,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

const SILENT = createScope('silent')
const StaleScopeContext = createContext<StaleScope | null>(null)
const FrameScopeContext = createContext<StaleScope | null>(null)

/** The kind of scope a part is drawn in, or undefined when there is none and it speaks for itself. */
export const useStaleScopeKind = (): StaleScope['kind'] | undefined => useContext(StaleScopeContext)?.kind

interface StaleGroup {
  /** `at`: the box the part is drawn in; none for the card itself, which is named first. */
  readonly add: (name: string, at?: Element | null) => () => void
  readonly names: () => readonly string[]
  readonly subscribe: (listener: () => void) => () => void
}

interface GroupEntry { at?: Element | null; name: string }

/** The card itself first, then its parts as they stand on the page, whichever of them reported first. */
const inPageOrder = (one: GroupEntry, other: GroupEntry): number => {
  if (!one.at || !other.at) { return Number(!!one.at) - Number(!!other.at) }
  if (one.at === other.at) { return 0 }
  return one.at.compareDocumentPosition(other.at) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1
}

const createGroup = (): StaleGroup => {
  const entries = new Set<GroupEntry>()
  const listeners = new Set<() => void>()
  let names: readonly string[] = []
  const emit = () => {
    names = [...new Set([...entries].sort(inPageOrder).map(({ name }) => name))]
    listeners.forEach((listener) => { listener() })
  }
  return {
    add: (name, at) => {
      const entry = { at, name }
      entries.add(entry)
      emit()
      return () => {
        entries.delete(entry)
        emit()
      }
    },
    names: () => names,
    subscribe: (listener) => {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
  }
}

const StaleGroupContext = createContext<StaleGroup | null>(null)
export const StaleGroupProvider = StaleGroupContext.Provider

/** Whether a card or a page header around this part marks for it. */
export const useInStaleGroup = (): boolean => useContext(StaleGroupContext) !== null

/**
 * Whether the answer of the widget being drawn is itself one that may be out of date; `cards`: it is, and it is several cards side by side
 * without a heading, so each of them gets the dot. Each WidgetRenderer provides its own.
 */
const OwnStaleContext = createContext<boolean | 'cards'>(false)
export const OwnStaleProvider = OwnStaleContext.Provider

/** For a widget that draws its rows as cards: whether each card gets the dot. */
export const useMarksOwnCards = (): boolean => useContext(OwnStaleContext) === 'cards'

/**
 * For a widget that marks for everything in it: `group` goes to a StaleGroupProvider around what it draws, and `label`, when there is
 * something to mark, names the parts. `itself`: what its own answer is called in that list. `joins`: it has no title of its own, so
 * inside a card that marks it marks nothing: it and what it holds are named by that card's dot.
 */
export const useStaleGroup = (itself: string, joins = false): { group: StaleGroup; label: string | undefined } => {
  const { t } = useTranslation()
  const group = useMemo(() => createGroup(), [])
  const own = useContext(OwnStaleContext) !== false
  const names = useSyncExternalStore(group.subscribe, group.names)
  const around = useContext(StaleGroupContext)
  const joined = joins ? around : null
  useLayoutEffect(() => (joined && own ? joined.add(itself) : undefined), [itself, joined, own])
  if (joined) { return { group: joined, label: undefined } }
  const parts = [...new Set(own ? [itself, ...names] : names)]
  return { group, label: parts.length > 0 ? t('app.widgets.stale-serve.mark', { parts: parts.join(', ') }) : undefined }
}

/**
 * Reports the part to its scope for as long as this is mounted, and under `name` to the card or header that marks for it. `box`: what the
 * part is drawn in, for its place among the others. Draws nothing.
 */
export const StalePartReport = ({ box, name, onRetry, part }: { box: RefObject<Element | null>; name?: string; onRetry: Retry; part: string }) => {
  const scope = useContext(StaleScopeContext)
  const group = useContext(StaleGroupContext)
  useLayoutEffect(() => (group && name && scope?.kind === 'content' ? group.add(name, box.current) : undefined), [box, group, name, scope])
  const latest = useRef(onRetry)
  latest.current = onRetry
  useLayoutEffect(() => {
    if (!scope || scope.kind === 'silent') { return undefined }
    return scope.report(part, () => latest.current())
  }, [part, scope])
  return null
}

const useReported = (scope: StaleScope): Snapshot => useSyncExternalStore(scope.subscribe, scope.snapshot)

const ScopeLine = ({ frame, scope }: { frame: StaleScope; scope: StaleScope }) => {
  const { count } = useReported(scope)
  const framed = useReported(frame).count > 0
  if (count === 0 && !framed) { return null }
  return <StaleLine count={count} frame={framed} onRetry={() => Promise.all([scope.retryAll(), frame.retryAll()])} />
}

/**
 * The content of a page, a drawer or a window: its line, above what it holds. `page`: the routed page, whose line also speaks for the
 * frame around it.
 */
export const StaleNoteScope = ({ children, page = false }: { children: ReactNode; page?: boolean }) => {
  const scope = useMemo(() => createScope('content'), [])
  const around = useContext(FrameScopeContext)
  const frame = page && around ? around : SILENT
  useLayoutEffect(() => (frame === SILENT ? undefined : frame.claim()), [frame])
  return (
    <StaleScopeContext.Provider value={scope}>
      <ScopeLine frame={frame} scope={scope} />
      <StaleGroupProvider value={null}>{children}</StaleGroupProvider>
    </StaleScopeContext.Provider>
  )
}

/** The portal's frame: the shell's own Layout and everything it draws around the page. */
export const FrameStaleScope = ({ children }: { children: ReactNode }) => {
  const scope = useMemo(() => createScope('frame'), [])
  return (
    <FrameScopeContext.Provider value={scope}>
      <StaleScopeContext.Provider value={scope}>{children}</StaleScopeContext.Provider>
    </FrameScopeContext.Provider>
  )
}

/** Parts that draw nothing (a Layout's `effects`): there is nothing on screen to call out of date. */
export const SilentStaleScope = ({ children }: { children: ReactNode }) => (
  <StaleScopeContext.Provider value={SILENT}>{children}</StaleScopeContext.Provider>
)

/** The frame's line while no page is there to say it. */
export const FrameStaleLine = () => {
  const frame = useContext(FrameScopeContext) ?? SILENT
  const { count, spokenFor } = useReported(frame)
  if (count === 0 || spokenFor) { return null }
  return <StaleLine count={0} frame onRetry={frame.retryAll} />
}
