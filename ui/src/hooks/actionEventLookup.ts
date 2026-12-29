/**
 * THE AWAITED EVENT, ASKED FOR. An action with `onEventNavigateTo` waits for one event on the stream. The stream
 * keeps no replay, so what was published while it reconnected is gone, and an event stored late may miss the wait.
 * `GET /events` holds both. Nothing is polled: it is read when the stream reopens and once before giving up.
 *
 * The read asks for the reason and the object (`reason`, `involved_object_uid`); an older events service ignores
 * both, so the caller compares every row itself. "The event did not come" may be said only when the service says
 * the list is complete (`X-Events-Status: complete`): anything else is "could not be read".
 *
 * A complete list is still only what this person may see: the events service answers `[]`, complete, to somebody
 * with no right to the object's namespace. What they may see is announced by the stream when it opens
 * (`X-Krateo-Event-Scope`, sseClient), so without an open stream, or outside that scope, it is "could not be read".
 */
import type { SSEK8sEvent } from '../utils/types'

import type { EventData } from './actionEvents'
import { fetchWithTimeout } from './actionFetch'
import type { EventScope } from './sseClient'

export interface EventLookupContext {
  eventsReadUrl?: string
  getAccessToken: () => string
}

/** The most rows `GET /events` answers, newest first. It has no pages. */
const ROWS = 200

/** One occurrence of an event: the same object counts up and gets a new time each time it happens again. */
const occurrence = (event: SSEK8sEvent): string => JSON.stringify([event.metadata?.uid, event.metadata?.name, event.count, event.lastTimestamp, event.eventTime])

export const awaitedEventLookup = (ctx: EventLookupContext, reason: string | undefined, offer: (event: EventData) => void) => {
  const earlier = new Set<string>()
  // Off for a write on an existing object whose earlier events could not all be read: old could pass for new.
  let blind = false
  let scope: EventScope | undefined

  const sees = (namespace: string | undefined): boolean => scope?.kind === 'all' || scope?.kind === 'unscoped'
    || (scope?.kind === 'namespaces' && !!namespace && scope.namespaces.includes(namespace))

  /** The rows, and whether they are all there is to read. */
  const read = async (uid?: string): Promise<{ complete: boolean; rows: SSEK8sEvent[] }> => {
    try {
      const query = new URLSearchParams({ limit: String(ROWS), ...(reason ? { reason } : {}), ...(uid ? { involved_object_uid: uid } : {}) })
      const response = await fetchWithTimeout(`${ctx.eventsReadUrl}/events?${query.toString()}`, { headers: { Authorization: `Bearer ${ctx.getAccessToken()}` } })
      const list: unknown = response.ok ? await response.json() : undefined
      if (!Array.isArray(list)) { return { complete: false, rows: [] } }
      return { complete: response.headers.get('X-Events-Status') === 'complete', rows: list as SSEK8sEvent[] }
    } catch {
      return { complete: false, rows: [] }
    }
  }

  return {
    /** Offers every row that was not there before the write. True when "not among them" can be trusted. */
    ask: async (uid: string, namespace: string | undefined): Promise<boolean> => {
      if (blind) { return false }
      const { complete, rows } = await read(uid)
      for (const event of rows) {
        if (!earlier.has(occurrence(event))) { offer(event as unknown as EventData) }
      }
      return complete && sees(namespace)
    },
    /** Before a write on an object that exists (its uid is not known yet, so the reason alone is asked for). */
    noteEarlierEvents: async (): Promise<void> => {
      if (!ctx.eventsReadUrl) { return }
      const { complete, rows } = await read()
      // A full page may have left earlier ones out, whatever the service calls it.
      blind = !complete || rows.length >= ROWS
      for (const event of rows) { earlier.add(occurrence(event)) }
    },
    possible: (): boolean => !!ctx.eventsReadUrl,
    /** What the stream said this person receives. */
    seesOnly: (announced: EventScope): void => { scope = announced },
  }
}
