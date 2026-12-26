/**
 * Precise live-refresh matching.
 *
 * A widget DECLARES `watch` — the involvedObject(s) it is tied to — and a k8s
 * event refreshes that widget only when the event's `involvedObject` matches one
 * of them. The SSE event carries a k8s ObjectReference (GVK + name/namespace/uid,
 * NOT the resource plural), so a matcher keys on `apiVersion` + `kind`:
 *   - no `name`  → any object of that kind ("GVR-level" — for lists/aggregates)
 *   - `namespace` → scope to a namespace
 *   - `name`     → one specific object (for detail widgets)
 * `watch` is a list, so a widget can be tied to several objects/kinds at once.
 */

/** A single watch matcher declared on a widget (a subset of a k8s ObjectReference). */
export interface WatchMatcher {
  /** group/version, e.g. `composition.krateo.io/v1alpha1`. */
  apiVersion: string
  /** e.g. `DemoClaim`. */
  kind: string
  /** Scope to a namespace; omit to match any. */
  namespace?: string
  /** A specific object; omit to match any object of this kind. */
  name?: string
}

/** The `involvedObject` of a k8s event (the only addressing info the SSE stream carries). */
export interface InvolvedObject {
  apiVersion?: string
  kind?: string
  namespace?: string
  name?: string
  uid?: string
}

/**
 * True iff the event's involvedObject matches ANY of the widget's watch matchers.
 * GVK must match; `namespace`/`name` constrain only when the matcher specifies them.
 */
export const involvedObjectMatchesWatch = (involved: InvolvedObject, watch: readonly WatchMatcher[]): boolean =>
  watch.some((matcher) =>
    involved.apiVersion === matcher.apiVersion
    && involved.kind === matcher.kind
    && (matcher.namespace === undefined || matcher.namespace === involved.namespace)
    && (matcher.name === undefined || matcher.name === involved.name))

/** What a widget hands over: react-query's `refetch`. The registry asks it NOT to cancel a read that is already running. */
type Invalidate = (options?: { cancelRefetch?: boolean }) => unknown

interface Registration {
  watch: readonly WatchMatcher[]
  invalidate: Invalidate
  /** Is a read of this widget's query running right now, whoever started it. Read when a read of ours is about to start. */
  isFetching: (() => boolean) | undefined
  /** A read of OURS is running. */
  running: boolean
  /** An event came while a read ran: ONE more read is owed, however many events came. */
  again: boolean
}

/**
 * Routes k8s events to the widgets whose declared `watch` matches, and refreshes each matching widget AT ONCE.
 *
 * There is no wait. An event that finds no read of the widget running starts one now; an event that comes while a read of
 * the widget runs (this one, or one another trigger started: the first load, a page change, a refresh by hand) leads to
 * exactly ONE more read when it ends, however many events came, never two, never none. A read never cancels a running one
 * (`cancelRefetch: false`): under constant events a long read would otherwise never finish. Widgets that don't watch the
 * resource never wake at all.
 */
export class LiveRefreshRegistry {
  private readonly registrations = new Set<Registration>()

  /** Register a widget's watch + its refetch callback (and, if it can say so, whether a read of its query runs); returns an unregister fn. */
  register(watch: readonly WatchMatcher[], invalidate: Invalidate, isFetching?: () => boolean): () => void {
    const registration: Registration = { again: false, invalidate, isFetching, running: false, watch }
    this.registrations.add(registration)

    return () => {
      registration.again = false
      this.registrations.delete(registration)
    }
  }

  /** Route one event's involvedObject to every registration whose watch matches. */
  handleEvent(involved: InvolvedObject): void {
    this.registrations.forEach((registration) => {
      if (involvedObjectMatchesWatch(involved, registration.watch)) {
        this.schedule(registration)
      }
    })
  }

  private schedule(registration: Registration): void {
    if (registration.running) {
      registration.again = true

      return
    }
    registration.running = true
    // A read of ANOTHER trigger is already running: it may have started before the change this event is about. We join it
    // (it is not cancelled) and owe ONE more read when it ends.
    if (registration.isFetching?.() === true) { registration.again = true }
    void Promise.resolve(registration.invalidate({ cancelRefetch: false }))
      .catch(() => undefined)
      .finally(() => {
        registration.running = false
        if (registration.again && this.registrations.has(registration)) {
          registration.again = false
          this.schedule(registration)
        }
      })
  }
}

/** App-wide registry instance; the firehose feeds it and widgets register against it. */
export const liveRefreshRegistry = new LiveRefreshRegistry()
