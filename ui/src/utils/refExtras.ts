import type { ResourceRef } from '../types/Widget'

/**
 * PER-ITEM EXTRAS OF A resourcesRefs ITEM (snowplow #1792).
 *
 * snowplow does not call a non-inline ref itself: it hands the SPA the ref's `path` and the ref's own
 * `extras` (an object of strings, never part of `path`), and the SPA reads the child at that path WITH
 * those extras. They are part of snowplow's cache key, so two refs with different extras are two cells,
 * and they win over the extras the parent's request carried, key by key.
 *
 * ONE SPELLING. The extras ride on the endpoint string itself, as the `extras` query parameter
 * (`refEndpoint`), because the endpoint is the identity every consumer already shares: RefChild's
 * query key, the prefetchers' key, a drawer's or modal's `widgetEndpoint`. So the prefetch key equals
 * the render key without any of them knowing about extras. The read (hooks/widgetRequest) then folds
 * them over the envelope it builds (`foldEmbeddedExtras`), in the query or in the body.
 */

/**
 * The keys an item's extras may never set: the paging window and the viewer's identity. snowplow refuses
 * them too (a failure entry); they are dropped here so a ref that carries one still reads, as itself.
 */
export const RESERVED_ITEM_EXTRAS: ReadonlySet<string> = new Set(['slice', 'username', 'groups', 'displayName', 'tz'])

/** The usable extras of a ref: string values under a key that is not reserved. Undefined when none. */
export const itemExtrasOf = (extras: unknown): Record<string, string> | undefined => {
  if (typeof extras !== 'object' || extras === null || Array.isArray(extras)) { return undefined }
  const kept = Object.entries(extras).filter((entry): entry is [string, string] => typeof entry[1] === 'string' && !RESERVED_ITEM_EXTRAS.has(entry[0]))
  return kept.length > 0 ? Object.fromEntries(kept) : undefined
}

/**
 * The endpoint a widget read of `ref` goes to: its `path`, with the ref's own extras on it. A ref
 * without extras (and any ref that is not a GET read) answers its `path` unchanged, byte for byte.
 */
export const refEndpoint = (ref: Pick<ResourceRef, 'extras' | 'path' | 'verb'>): string => {
  const extras = ref.verb === 'GET' ? itemExtrasOf(ref.extras) : undefined
  if (!extras || !ref.path) { return ref.path }
  return `${ref.path}${ref.path.includes('?') ? '&' : '?'}extras=${encodeURIComponent(JSON.stringify(extras))}`
}

/**
 * Take the item's extras off a read's URL and lay them over the envelope the read would send: the item's
 * value wins on a shared key, in place (so key order, and the string, are the parent's for every other
 * key). A URL carrying none leaves the envelope exactly as it was.
 */
export const foldEmbeddedExtras = (requestUrl: URL, extrasParam: string): string => {
  const embedded = requestUrl.searchParams.get('extras')
  if (embedded === null) { return extrasParam }
  requestUrl.searchParams.delete('extras')
  let parsed: unknown
  try {
    parsed = JSON.parse(embedded)
  } catch {
    return extrasParam
  }
  const item = itemExtrasOf(parsed)
  if (!item) { return extrasParam }
  const merged: Record<string, unknown> = extrasParam ? JSON.parse(extrasParam) as Record<string, unknown> : {}
  for (const [key, value] of Object.entries(item)) { merged[key] = value }
  return JSON.stringify(merged)
}
