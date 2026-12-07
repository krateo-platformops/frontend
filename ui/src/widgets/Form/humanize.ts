/**
 * A schema key read as a person would say it: `enablePDB` is "Enable PDB", `max_connections` is
 * "Max connections", `primary-update-strategy` is "Primary update strategy".
 *
 * Words are cut at `_`, `-`, `.` and spaces, at a lower-to-upper change (`imageName`), and before the
 * last capital of a run of capitals (`HTTPServer` is "HTTP" and "Server"). A word of two or more
 * capitals stays as it is (an acronym: PDB, URL, CPU); every other word is lower-case, and the
 * first one is capitalised. No list of words is involved: only the shape of the key.
 */
const WORD_BOUNDARY = /([\p{Ll}\p{N}])(\p{Lu})|(\p{Lu}+)(\p{Lu}\p{Ll})/gu

export const humanizeKey = (key: string): string => {
  const words = key
    .replace(WORD_BOUNDARY, '$1$3 $2$4')
    .split(/[\s_.-]+/u)
    .filter(Boolean)
    .map((word) => (/^\p{Lu}{2,}$/u.test(word) ? word : word.toLowerCase()))
  if (!words.length) { return key }
  const [first, ...rest] = words
  return [first.charAt(0).toUpperCase() + first.slice(1), ...rest].join(' ')
}
