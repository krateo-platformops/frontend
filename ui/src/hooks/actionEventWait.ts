/**
 * THE WAIT FOR ONE EVENT of an action with `onEventNavigateTo`: what arrives on the stream, what is read from
 * `GET /events` (actionEventLookup.ts), and which of it is the awaited event.
 */
import { awaitedEventLookup, type EventLookupContext } from './actionEventLookup'
import type { EventData } from './actionEvents'
import type { SseSubscriber } from './sseClient'

export interface EventWaitContext extends EventLookupContext {
  eventsBaseUrl: string
  subscribeSse: (url: string, topic: string, subscriber: SseSubscriber) => () => void
}

export const awaitedEventWait = (ctx: EventWaitContext, reason: string | undefined) => {
  let uid: string | null = null
  let namespace: string | undefined
  let reopened = false
  let received = false
  let unsubscribe: () => void = () => undefined
  let act: (event: EventData) => void = () => undefined
  // The awaited event can arrive before the write's answer names the object: kept, and offered again once it does.
  const early: EventData[] = []

  // True at most once: the first event of this reason on this object.
  const offer = (event: EventData): void => {
    if (!uid) {
      early.push(event)
      return
    }
    if (received || event.reason !== reason || event.involvedObject.uid !== uid) { return }
    received = true
    unsubscribe()
    act(event)
  }
  const lookup = awaitedEventLookup(ctx, reason, offer)
  const look = (): void => {
    if (uid && !received && lookup.possible()) { void lookup.ask(uid, namespace) }
  }

  return {
    /** At the time limit: asked once more before anything is said. `unread`: it could not be looked for. */
    lastLook: (giveUp: (unread: boolean) => void): void => {
      if (received || !uid || !lookup.possible()) {
        giveUp(false)
        return
      }
      void lookup.ask(uid, namespace).then((complete) => { giveUp(!complete) })
    },
    noteEarlierEvents: lookup.noteEarlierEvents,
    /** The write's answer named the object. */
    objectKnown: (objectUid: string, objectNamespace: string | undefined): void => {
      uid = objectUid
      namespace = objectNamespace
      for (const event of early.splice(0)) { offer(event) }
      // The stream reopened before the object was known.
      if (reopened) { look() }
    },
    received: (): boolean => received,
    /** `onEvent` is called once, with the awaited event. Returns the way to stop listening. */
    subscribe: (onEvent: (event: EventData) => void): (() => void) => {
      act = onEvent
      unsubscribe = ctx.subscribeSse(`${ctx.eventsBaseUrl}/notifications`, 'krateo', {
        onMessage: (raw) => {
          // Guarded like every other subscriber (useGetEvents, useLiveRefresh, useSseStream):
          // the stream is shared, so a malformed frame must be this subscriber's problem alone.
          let event: EventData
          try {
            event = JSON.parse(raw) as EventData
          } catch (error) {
            console.error('[action] could not parse an event from the stream:', error)
            return
          }
          offer(event)
        },
        // What was published while the stream was down never comes: read it.
        onOpen: (info) => {
          lookup.seesOnly(info.scope)
          if (!info.reopened) { return }
          reopened = true
          look()
        },
      })
      return () => { unsubscribe() }
    },
  }
}
