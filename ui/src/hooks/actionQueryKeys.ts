/**
 * `queryKeys` on a `navigate` action: query parameters whose VALUES are catalog messages, added to the address when
 * the person clicks, so a page can hand a sentence on (a subject for a form) in the language the viewer reads. The
 * chart cannot write it itself: it does not know the language, which the frontend alone settles (i18n/personalLocale).
 *
 * Rules, each pinned by a test:
 * - a key the catalog does not have adds NOTHING: the key's name is never put into an address nor shown;
 * - a parameter the `path` already carries keeps the path's value: the path is what the author wrote out;
 * - the value is URL-encoded; the query string already there is kept as it was, and a `#fragment` stays last.
 */
import { hasMessage, resolveMessage } from '../i18n'

/** The address with each `queryKeys` entry appended as `name=<text>`; the address itself when nothing is to be added. */
export const withQueryKeys = (address: string, queryKeys: Readonly<Record<string, string>> | undefined): string => {
  if (!queryKeys) { return address }
  const hashAt = address.indexOf('#')
  const beforeHash = hashAt === -1 ? address : address.slice(0, hashAt)
  const hash = hashAt === -1 ? '' : address.slice(hashAt)
  const queryAt = beforeHash.indexOf('?')
  const base = queryAt === -1 ? beforeHash : beforeHash.slice(0, queryAt)
  const query = queryAt === -1 ? '' : beforeHash.slice(queryAt + 1)
  const present = new Set(query.split('&').filter(Boolean).map((pair) => {
    try {
      return decodeURIComponent(pair.split('=')[0].replace(/\+/g, ' '))
    } catch {
      return pair.split('=')[0]
    }
  }))
  const added = Object.entries(queryKeys)
    .filter(([name, key]) => name !== '' && !present.has(name) && typeof key === 'string' && hasMessage(key))
    .map(([name, key]) => `${encodeURIComponent(name)}=${encodeURIComponent(resolveMessage(key))}`)
  if (added.length === 0) { return address }
  return `${base}?${[query, ...added].filter(Boolean).join('&')}${hash}`
}
