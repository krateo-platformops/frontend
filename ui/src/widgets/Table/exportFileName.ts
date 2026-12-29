/**
 * The name of an exported file. The server may give one in Content-Disposition (the header is only readable where the
 * server exposes it); it is used when it is a plain file name with the chosen format's ending, otherwise ours stays.
 */

/** `name=value` pairs after the disposition type; a quoted value may hold semicolons. */
const PARAMETER = /;\s*([\w!#$&+.^`|~-]+\*?)\s*=\s*("(?:\\.|[^"\\])*"|[^;]*)/g

/** RFC 5987 `charset'language'percent-encoded`; anything but well-formed UTF-8 is no name. */
const decodeExtended = (value: string): string | null => {
  const [, encoded] = /^utf-8'[^']*'(.*)$/i.exec(value) ?? []
  if (encoded === undefined) { return null }
  try {
    return decodeURIComponent(encoded)
  } catch {
    return null
  }
}

/** The last path part, without control characters or leading dots; null unless it keeps a name before the ending. */
const plain = (name: string, ending: string): string | null => {
  const last = (name.split(/[/\\]/).pop() ?? '')
    .replace(/[\p{Cc}\p{Cf}]/gu, '')
    .replace(/^[.\s]+/, '')
    .trim()
  return last.length > ending.length && last.toLowerCase().endsWith(ending.toLowerCase()) ? last : null
}

/** `fallback` is today's name; its ending is the one the server's name must have. `filename*` wins over `filename`. */
export const exportFileName = (disposition: string | null, fallback: string): string => {
  if (!disposition) { return fallback }
  const values = new Map<string, string>()
  for (const [, name = '', value = ''] of disposition.matchAll(PARAMETER)) {
    values.set(name.toLowerCase(), value.trim().replace(/^"(.*)"$/, '$1').replace(/\\(.)/g, '$1'))
  }
  const ending = fallback.slice(fallback.lastIndexOf('.'))
  const extended = values.get('filename*')
  const given = values.get('filename')
  const decoded = extended === undefined ? null : decodeExtended(extended)
  return (decoded === null ? null : plain(decoded, ending)) ?? (given === undefined ? null : plain(given, ending)) ?? fallback
}
