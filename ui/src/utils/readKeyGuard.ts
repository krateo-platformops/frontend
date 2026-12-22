/**
 * THE READ-LOOP GUARD: no page may keep a widget reading for ever without anybody doing anything.
 *
 * A widget's read key (endpoint + the extras it is read with) changes for reasons that are the page's own: a Select
 * registers its default, the address gains a parameter, a route param arrives. Each change is one read. A page whose
 * widgets change each other's keys in turn (A, B, A, B, ...) never settles, and nothing in it is a person acting: it
 * froze a browser tab and sent 12,505 /call a minute to the platform.
 *
 * What is counted is per widget (its endpoint), within one stretch of the page's life: the changes of its read key, and how many
 * of them went BACK to a key the widget already had in that stretch. There is no clock and no fixed rate. A stretch ends
 *   - at each ACTION OF THE PERSON (click, key, input, change, back/forward), and
 *   - when the PAGE HAS COME TO REST: `REST_AFTER_QUIET_COMMITS` renders of any widget in a row with no read in flight and no
 *     key change anywhere (a dashboard on a wall that changes a key now and then never gathers changes across days), and
 *   - at a live-refresh event (`markPersonAction` is the same call: something outside the page happened).
 * A loop never comes to rest: some key changes in every few renders, or a read is in flight.
 *
 *   - A first load that settles walks forward: no default, then the first default, then the second. Every key new. It
 *     takes one change per defaulted control on the page, and none of them is a return.
 *   - A loop returns: the key it left is the key it comes back to. `RETURNS_TO_STOP` returns stop it, which is two full
 *     rounds of the cycle and a third key back: nothing a page that settles does.
 *   - A key that never repeats and never settles (a counter in it) is stopped by `CHANGES_TO_STOP`, far above any page
 *     counted below.
 * Typing in a search box is an action per keystroke, so it starts a new stretch each time: it never counts.
 *
 * Stopped, the widget keeps the key it last had content for, so it reads no more and shows what it showed; a new action
 * of the person lifts the stop (the page then has to loop again to be stopped again), and so does "Try again".
 *
 * In a test the guard THROWS instead of stopping: a loop in a page under test is a fault to fix, never to hide.
 *
 * LIMITS. It counts changes of a read key. A render loop whose key never changes (a component that sets state in an effect
 * for ever) is not seen by it; no such case is known. And a widget that keeps one key but is unmounted and mounted for ever
 * is seen only through the keys of the widgets around it.
 */

/** Returns to an already seen key, within one stretch, that stop a widget. A page that settles has none. */
export const RETURNS_TO_STOP = 3
/** Changes of one widget's key within one stretch that stop it whatever they are. The deployed pages are at 2 to 4. */
export const CHANGES_TO_STOP = 25
/**
 * Renders in a row, of any widget, with nothing in flight and no key change anywhere, that mean the page is at rest.
 * WHY EIGHT AND NOT TWO. One loop turn is a key change and the one to three renders that follow it (the Select's, its container's,
 * the renderer's loading state), and a turn with its answer already in the cache has nothing in flight. Two quiet renders in a row
 * therefore happen INSIDE a loop and would let it count itself as at rest. Eight is more than three times the longest turn measured
 * (2-3 renders, costs page, 2026-12-22) and still small enough that a page which really rests does so within a blink of renders.
 * If a loop is ever seen to slip through with turns longer than this, raise it, and add the case to readKeyGuard.test.ts first.
 */
export const REST_AFTER_QUIET_COMMITS = 8
/** The keys a stopped widget remembers to find its last good one in. */
const REMEMBERED = 12

interface Track {
  /** The action stretch this track counts in. */
  stretch: number
  readonly seen: Set<string>
  readonly recent: string[]
  last: string | undefined
  returns: number
  changes: number
  /** The stretch the widget was stopped in, if it is. */
  stoppedIn: number | undefined
  /** The key a stopped widget holds: the last one that had content when it was stopped. */
  held: string | undefined
}

export interface ReadLoopReport {
  readonly widget: string
  /** The path of the page, without its query. */
  readonly page: string
  readonly changes: number
  readonly returns: number
  /** The NAMES of the parameters whose value differed between the keys it alternated between. Never the values: they can be personal. */
  readonly names: readonly string[]
}

/** The parameter names whose value is not the same in every one of `keys` (a read key is the JSON of the extras, or ''). */
export const alternatingNames = (keys: readonly string[]): string[] => {
  const parsed = keys.map((key): Record<string, unknown> => {
    try {
      return key ? JSON.parse(key) as Record<string, unknown> : {}
    } catch {
      return {}
    }
  })
  const names = new Set(parsed.flatMap((entry) => Object.keys(entry)))
  return [...names].filter((name) => new Set(parsed.map((entry) => JSON.stringify(entry[name]))).size > 1).sort()
}

let stretch = 0
/** Key changes of every widget in all, so that a render can tell whether anything changed since the last. */
let allChanges = 0
let seenChanges = 0
let quietCommits = 0
/** One set of tracks per query cache (the app has one; each test has its own, so a test never counts another's renders). */
interface Scope { readonly tracks: Map<string, Track>; readonly reported: Set<string> }
const scopes = new WeakMap<object, Scope>()
const scopeOf = (owner: object): Scope => {
  const existing = scopes.get(owner)
  if (existing) { return existing }
  const fresh: Scope = { reported: new Set(), tracks: new Map() }
  scopes.set(owner, fresh)
  return fresh
}
let installed = false

/** The person did something: every widget's count starts again, and a stopped widget reads again. */
export const markPersonAction = (): void => { stretch += 1 }

/**
 * Called after every render of a widget's read hook, with whether no read is in flight anywhere. Enough quiet renders in a row
 * (nothing in flight, no key changed anywhere) end the stretch: the page has come to rest.
 */
export const noteCommit = (nothingInFlight: boolean): void => {
  if (nothingInFlight && allChanges === seenChanges) {
    quietCommits += 1
  } else {
    quietCommits = 0
  }
  seenChanges = allChanges
  if (quietCommits >= REST_AFTER_QUIET_COMMITS) {
    quietCommits = 0
    stretch += 1
  }
}

/** Listen for the person's actions, once. Capture phase, so a handler that stops propagation still counts. */
export const installActionListeners = (): void => {
  if (installed || typeof window === 'undefined') { return }
  installed = true
  for (const type of ['click', 'keydown', 'input', 'change', 'pointerdown', 'popstate']) {
    window.addEventListener(type, markPersonAction, { capture: true, passive: true })
  }
}

const trackOf = ({ tracks }: Scope, widget: string): Track => {
  const existing = tracks.get(widget)
  if (existing) { return existing }
  const fresh: Track = { changes: 0, held: undefined, last: undefined, recent: [], returns: 0, seen: new Set(), stoppedIn: undefined, stretch }
  tracks.set(widget, fresh)
  return fresh
}

export interface Observation {
  readonly stopped: boolean
  /** The stopped widget's last key with content, per `hasContent`; undefined when not stopped or none has. */
  readonly holdKey: string | undefined
  readonly report: ReadLoopReport | undefined
}

/**
 * One render of `widget` with the key it is read with now. Idempotent for the same key (a render that happens twice,
 * StrictMode's, counts once). `hasContent` says whether a key has an answer in the cache.
 */
export const observeReadKey = (owner: object, widget: string, key: string, hasContent: (key: string) => boolean, page: string): Observation => {
  const track = trackOf(scopeOf(owner), widget)
  if (track.stretch !== stretch) {
    track.stretch = stretch
    track.seen.clear()
    if (track.last !== undefined) { track.seen.add(track.last) }
    track.returns = 0
    track.changes = 0
    track.stoppedIn = undefined
    track.held = undefined
  }
  let report: ReadLoopReport | undefined
  if (key !== track.last) {
    if (track.last !== undefined) {
      track.changes += 1
      allChanges += 1
      if (track.seen.has(key)) { track.returns += 1 }
    }
    track.seen.add(key)
    track.last = key
    track.recent.push(key)
    if (track.recent.length > REMEMBERED) { track.recent.shift() }
    if (track.stoppedIn === undefined && (track.returns >= RETURNS_TO_STOP || track.changes >= CHANGES_TO_STOP)) {
      track.stoppedIn = track.stretch
      // Newest first: the last key that has content, so what stays on screen is what was last good.
      track.held = [...track.recent].reverse().find(hasContent) ?? key
      report = { changes: track.changes, names: alternatingNames(track.recent), page, returns: track.returns, widget }
    }
  }
  if (track.stoppedIn === undefined) { return { holdKey: undefined, report, stopped: false } }
  return { holdKey: track.held, report, stopped: true }
}

/** "Try again": the widget counts afresh and follows its key again. */
export const retryReadKey = (owner: object, widget: string): void => {
  // `reported` is kept: a loop that starts again after "Try again" is the same fault on the same visit, and is not reported twice.
  scopeOf(owner).tracks.delete(widget)
}

/** The reports already made, so one stopped widget is logged once. */
export const firstReport = (owner: object, report: ReadLoopReport): boolean => {
  const { reported } = scopeOf(owner)
  // Per widget and page: a visit to another page reports again.
  const id = `${report.widget}\n${report.page}`
  if (reported.has(id)) { return false }
  reported.add(id)
  return true
}

/** For tests: the person's actions start counting from nothing. */
export const resetReadKeyGuard = (): void => {
  stretch = 0
  allChanges = 0
  seenChanges = 0
  quietCommits = 0
}
