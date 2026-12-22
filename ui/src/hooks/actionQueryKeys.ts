/**
 * `queryKeys` on a `navigate` action: query parameters whose VALUES are catalog messages, added to the address when
 * the person clicks, so a page can hand a sentence on (a subject and a text for a form) in the language the viewer
 * reads. The chart cannot write it itself: it does not know the language, which the frontend alone settles
 * (i18n/personalLocale).
 *
 * `queryMessageValues`, beside it and by the same parameter name, gives the message its values (an ICU argument each).
 * One value is always there: `pageAddress`, the address of the page that is open, which is the browser's own and not
 * a datum the chart could know. A chart cannot set it: its own entry of that name is ignored.
 *
 * Rules, each pinned by a test:
 * - a key the catalog does not have adds NOTHING: the key's name is never put into an address nor shown;
 * - a message that needs a value it was not given adds NOTHING either, for the same reason;
 * - a parameter the `path` already carries keeps the path's value: the path is what the author wrote out;
 * - `pageAddress` is the origin and the path only: the query and the fragment can hold filters and personal data;
 * - the value is URL-encoded, and cut (ending with an ellipsis) so that the ENCODED value stays within MAX_ENCODED_VALUE;
 * - the query string already there is kept as it was, and a `#fragment` stays last.
 */
import { hasMessage, type MessageParams, resolveMessage } from '../i18n'

/** The most an encoded value may take of the address. A person's own message and a line break encode to a few characters each. */
export const MAX_ENCODED_VALUE = 1800

/** The built-in parameter every `queryKeys` message can use. */
export const PAGE_ADDRESS_PARAM = 'pageAddress'

/** The address of the open page for a message: its origin and its path, without the query and the fragment. */
export const openPageAddress = (where: Pick<Location, 'origin' | 'pathname'> = window.location): string => `${where.origin}${where.pathname}`

/** `text` cut at a whole character, with an ellipsis, so that its encoded form is at most `max` long; the text itself when it already is. */
export const cutEncoded = (text: string, max: number = MAX_ENCODED_VALUE): string => {
  if (encodeURIComponent(text).length <= max) { return text }
  const characters = Array.from(text)
  let low = 0
  let high = characters.length
  while (low < high) {
    const middle = Math.ceil((low + high) / 2)
    if (encodeURIComponent(`${characters.slice(0, middle).join('')}…`).length <= max) {
      low = middle
    } else {
      high = middle - 1
    }
  }
  return `${characters.slice(0, low).join('')}…`
}

const scalarParams = (given: unknown): MessageParams => {
  const out: MessageParams = {}
  if (typeof given !== 'object' || given === null || Array.isArray(given)) { return out }
  for (const [name, value] of Object.entries(given)) {
    if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') { out[name] = value }
  }
  return out
}

/** The address with each `queryKeys` entry appended as `name=<text>`; the address itself when nothing is to be added. */
export const withQueryKeys = (
  address: string,
  queryKeys: Readonly<Record<string, string>> | undefined,
  queryMessageValues?: Readonly<Record<string, Readonly<Record<string, string | number>>>>,
  pageAddress?: string,
): string => {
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
    .map(([name, key]) => {
      // The built-in value is last: whatever the chart sent under that name is not the page's address.
      const params: MessageParams = { ...scalarParams(queryMessageValues?.[name]), [PAGE_ADDRESS_PARAM]: pageAddress ?? openPageAddress() }
      // `literal: ''`: a message that needs a value it was not given answers empty, and an empty text adds nothing (never the key).
      return [name, resolveMessage(key, { literal: '', params })] as const
    })
    .filter(([, text]) => text !== '')
    .map(([name, text]) => `${encodeURIComponent(name)}=${encodeURIComponent(cutEncoded(text))}`)
  if (added.length === 0) { return address }
  return `${base}?${[query, ...added].filter(Boolean).join('&')}${hash}`
}
