import type { SSEK8sEvent } from './types'

/**
 * What one occurrence of a Kubernetes event is known by. A stream may send again what it sent a moment ago, or what a read already
 * answered: a list holds the same occurrence once. A repeat of the event is another one (its time and count move).
 */
export const occurrenceOf = (event: SSEK8sEvent): string => JSON.stringify([
  event.metadata?.uid, event.metadata?.name, event.involvedObject?.uid, event.reason, event.message,
  event.firstTimestamp, event.lastTimestamp, event.eventTime, event.count, event.series?.count, event.series?.lastObservedTime,
])
