import type { QueryKey } from '@tanstack/react-query'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect, useMemo, useState } from 'react'

import { useConfigContext } from '../context/ConfigContext'
import { useWidgetTransport } from '../transport/widgetTransport'
import { occurrenceOf } from '../utils/eventOccurrence'
import type { SSEK8sEvent } from '../utils/types'

import type { EventScope } from './sseClient'

const MAX_EVENTS = 200

/** The list with `event` on top, capped; the same list when it already holds this occurrence. */
const withEvent = (held: SSEK8sEvent[], event: SSEK8sEvent): SSEK8sEvent[] => {
  const occurrence = occurrenceOf(event)

  return held.some((other) => occurrenceOf(other) === occurrence) ? held : [event, ...held].slice(0, MAX_EVENTS)
}

/**
 * The events feed (GET /events) and its live stream (/notifications) — the notifications bell's data.
 *
 * Both need the signed-in session, and both take it from the widget transport in context: the
 * bearer and the shared SSE client are the session's (transport/widgetTransport.ts), and this hook
 * imports neither. Outside the signed-in shell there is no session, so nothing is fetched and no
 * stream opens — not because a flag says so, but because there is nothing to fetch it with.
 */
export function useGetEvents({ registerToSSE = true, topic = 'krateo' }: { topic?: string; registerToSSE?: boolean }) {
  const { config } = useConfigContext()
  const { live, session } = useWidgetTransport()

  // list of events
  const eventsUrl = `${config!.api.EVENTS_API_BASE_URL}/events`

  // stream of events
  const notificationsUrl = `${config!.api.EVENTS_PUSH_API_BASE_URL}/notifications`

  const queryKey: QueryKey = useMemo(() => ['events', eventsUrl, 'topic', topic], [eventsUrl, topic])

  const queryClient = useQueryClient()
  // The scope the proxy announced on the LAST successful open. Not "the scope": a stream that has
  // dropped leaves this stale by definition, which is why the drawer pairs it with the fact that
  // nothing is connected rather than rendering it alone.
  const [scope, setScope] = useState<EventScope>({ kind: 'unscoped' })
  // The session is not in the key: it is the shell's, fixed for every tree this hook renders in.
  // eslint-disable-next-line @tanstack/query/exhaustive-deps
  const queryResult = useQuery({
    enabled: !!session,
    gcTime: Infinity,
    queryFn: async () => {
      if (!session) { return [] }
      // sse-proxy verifies the caller's JWT (RS256/JWKS) on /events; forward it
      // as a Bearer header exactly like every other backend call.
      const res = await fetch(eventsUrl, {
        headers: { Authorization: `Bearer ${session.getAccessToken()}` },
      })
      const notifications = (await res.json()) as SSEK8sEvent[]
      // sse-proxy caps /events at 200 today; capping here keeps the bound this hook's own.
      return notifications.slice(0, MAX_EVENTS)
    },

    queryKey,
    /* Prevent all automatic refetching, SSE will handle new events  */
    refetchOnMount: false,
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
    staleTime: Infinity,
    // A prepend shifts every index, so structural sharing would deep-copy the whole list on each event.
    structuralSharing: false,
  })

  const subscribeSse = live ? session?.subscribeSse : undefined
  useEffect(() => {
    if (!registerToSSE || !subscribeSse) {
      return
    }

    // Subscribe through the shared SSE client so we don't open a second connection to
    // /notifications when other widgets (List/Listy) listen to the same stream.
    // The URL carries NO credential: sseClient authenticates with `Authorization: Bearer`
    // (installer#395 — the token used to ride as ?access_token= and reach the access logs).
    return subscribeSse(notificationsUrl, topic, {
      // No log here: sseClient says why on every path that reaches a subscriber's onError.
      onMessage: (raw) => {
        try {
          const data = JSON.parse(raw) as SSEK8sEvent
          // Capped on every event: a background tab defers react-query's notifications, and during an
          // event burst each pending notification pins the list it carries.
          queryClient.setQueryData(queryKey, (prev: SSEK8sEvent[]) => withEvent(prev || [], data))
        } catch (error) {
          console.error('Error parsing event data:', error)
        }
      },
      onOpen: ({ reopened, scope: announced }) => {
        setScope(announced)
        // A REOPEN has a hole in it. sse-proxy keeps no replay and sends no ids, so every event
        // published while the stream was down is simply gone — and this list is append-only from
        // the stream's side, so the hole would sit in the bell until a reload. Refetch the
        // baseline instead; GET /events is the only thing that can fill it.
        //
        // Guarded on `reopened` because the FIRST open happens next to this hook's own useQuery:
        // invalidating there would refetch the list we are already fetching, on every mount.
        if (reopened) {
          void queryClient.invalidateQueries({ queryKey })
        }
      },
    })
  }, [notificationsUrl, topic, queryClient, queryKey, registerToSSE, subscribeSse])

  // Deliberately NOT `{ ...queryResult, scope }`: spreading a react-query result makes the
  // consumer observe every field of the query and re-render on all of them
  // (@tanstack/query/no-rest-destructuring). These three are what the bell actually reads.
  return { data: queryResult.data, isLoading: queryResult.isLoading, scope }
}
