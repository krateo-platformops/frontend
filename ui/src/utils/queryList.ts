/**
 * A LIST of values in ONE query parameter (`?<queryParam>=a,b,c`), safe for values that contain a comma.
 *
 * The written form: a bare `,` separates values; inside a value `\,` is a comma and `\\` is a backslash.
 * A value with neither character is written byte for byte as before, so an address made earlier, and a
 * data source that splits the string at commas, keep working for every value without a comma. The
 * extras envelope carries the string as it is (one string per key), so nothing else changes.
 *
 * Empty values are not representable (as before: an empty piece was always dropped), and a lone
 * backslash at the very end is read as a backslash.
 *
 * `splitList(joinList(values))` is `values` for every list of non-empty strings.
 */

/** Write a list: escape the two special characters inside each value, join with a bare comma. */
export const joinList = (values: readonly string[]): string => values
  .filter((value) => value !== '')
  .map((value) => value.replace(/[\\,]/g, (character) => `\\${character}`))
  .join(',')

/** Read a list written by `joinList` (or by the old join: a string without a backslash reads as before). */
export const splitList = (raw: string): string[] => {
  const values: string[] = []
  let current = ''
  for (let index = 0; index < raw.length; index += 1) {
    const character = raw[index]
    if (character === '\\' && index + 1 < raw.length) {
      index += 1
      current += raw[index]
    } else if (character === ',') {
      if (current !== '') { values.push(current) }
      current = ''
    } else {
      current += character
    }
  }
  if (current !== '') { values.push(current) }
  return values
}
