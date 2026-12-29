import { useContext, useEffect, useRef, useState } from 'react'

import { useConfigContext } from '../context/ConfigContext'
import { ParentRefetchContext } from '../context/ParentRefetchContext'
import { useWidgetTransport } from '../transport/widgetTransport'
import { occurrenceOf } from '../utils/eventOccurrence'
import type { SSEK8sEvent } from '../utils/types'

/** Lists on one page share a connection and hear of its reopening together: each reads again at its own moment inside this window. */
export const RELOAD_SPREAD_MS = 3000

/** When a Kubernetes event happened; 0 for anything that is not one. */
const eventTime = (item: unknown): number => {
  const event = item as { eventTime?: string; firstTimestamp?: string; involvedObject?: unknown; lastTimestamp?: string } | null
  if (!event || typeof event !== 'object' || !event.involvedObject) { return 0 }
  return Date.parse(event.lastTimestamp ?? event.firstTimestamp ?? event.eventTime ?? '') || 0
}

/**
 * `item` on top; an event that arrives late goes below the events that are newer than it. An event occurrence the list already
 * holds is not added again. Anything that is not an event (a log line) may say the same thing twice, and both are kept.
 */
const place = <T>(items: T[], item: T): T[] => {
  const at = eventTime(item)
  if (at) {
    const occurrence = occurrenceOf(item as SSEK8sEvent)
    if (items.some((other) => eventTime(other) === at && occurrenceOf(other as SSEK8sEvent) === occurrence)) { return items }
  }
  // Non-events, and events no newer than this one, go below it.
  const below = (other: T): boolean => (eventTime(other) || 0) <= at
  const found = at ? items.findIndex(below) : 0
  const index = found === -1 ? items.length : found
  return [...items.slice(0, index), item, ...items.slice(index)]
}

/**
 * Generic Server-Sent-Events stream: subscribes to `topic` at `endpoint`
 * (resolved under `EVENTS_PUSH_API_BASE_URL`) and puts each parsed message on
 * top of a capped buffer. Decoupled from any item shape — the data source concern,
 * separate from presentation (ListView) and domain mapping (itemTemplate).
 *
 * The stream keeps no replay, so when its connection reopens the widget reads itself again, once, and the list
 * starts over from that answer: `initial`, with what has arrived since on top. One read at a time: a stream that
 * drops again while it runs asks for one more after it, however often it drops.
 *
 * The stream is a signed-in channel: the shared SSE client authenticates with the session's bearer,
 * and it is reached only through the session on a `live` widget transport. A public page's anonymous
 * transport is not live and has no session, so there the stream is simply not opened and the list keeps `initial`.
 */
export const useSseStream = <T >({ endpoint, initial, max = 200, topic }: {
  endpoint?: string
  topic?: string
  initial: T[]
  max?: number
}): { connecting: boolean; items: T[] } => {
  const { config } = useConfigContext()
  const transport = useWidgetTransport()
  const subscribeSse = transport.live ? transport.session?.subscribeSse : undefined
  const [items, setItems] = useState<T[]>(initial)
  const [connecting, setConnecting] = useState<boolean>(!!endpoint && !!topic)
  // The read of the widget this list belongs to (WidgetRenderer).
  const reload = useContext(ParentRefetchContext)
  // The address the stream is under: the subscription follows its value, not the config object's identity.
  const pushBaseUrl = config?.api.EVENTS_PUSH_API_BASE_URL
  const reloadRef = useRef(reload)
  reloadRef.current = reload
  /** What has arrived since the list asked to be read again; null when it has not. */
  const sinceReload = useRef<T[] | null>(null)
  const answered = useRef(initial)

  useEffect(() => {
    if (answered.current === initial) { return }
    answered.current = initial
    const since = sinceReload.current
    if (!since) { return }
    sinceReload.current = null
    const read = new Set(initial.map((item) => JSON.stringify(item)))
    setItems(since.filter((item) => !read.has(JSON.stringify(item))).reduce(place, initial).slice(0, max))
  }, [initial, max])

  useEffect(() => {
    if (!endpoint || !topic || !subscribeSse) {
      setConnecting(false)
      return
    }

    const url = `${pushBaseUrl}${endpoint.endsWith('/') ? endpoint.slice(0, -1) : endpoint}`
    const timeout = setTimeout(() => setConnecting(false), 10000)
    let reloading: ReturnType<typeof setTimeout> | undefined
    let reading = false
    let readAgain = false
    let closed = false

    const reloadSoon = () => {
      if (reloading) { return }
      if (reading) {
        readAgain = true
        return
      }
      reloading = setTimeout(() => {
        reloading = undefined
        reading = true
        sinceReload.current = []
        void Promise.resolve(reloadRef.current?.()).catch(() => undefined).then(() => {
          reading = false
          if (readAgain && !closed) {
            readAgain = false
            reloadSoon()
          }
        })
      }, Math.random() * RELOAD_SPREAD_MS)
    }

    // Subscribe through the shared SSE client: one connection per url, shared with
    // Notifications / other streams on the same endpoint instead of a socket each.
    const unsubscribe = subscribeSse(url, topic, {
      onError: () => { setConnecting(false) },
      onMessage: (raw) => {
        try {
          const data = JSON.parse(raw) as T
          // Kept to the cap: an answer that says what the last one said never clears it.
          if (sinceReload.current) { sinceReload.current = [...sinceReload.current, data].slice(-max) }
          setItems((prev) => place(prev, data).slice(0, max))
          setConnecting(false)
        } catch (error) {
          console.error('Error parsing SSE data:', error)
        }
      },
      onOpen: ({ reopened }) => {
        if (reopened) { reloadSoon() }
      },
    })

    return () => {
      closed = true
      unsubscribe()
      clearTimeout(timeout)
      clearTimeout(reloading)
    }
  }, [pushBaseUrl, endpoint, topic, max, subscribeSse])

  return { connecting, items }
}
