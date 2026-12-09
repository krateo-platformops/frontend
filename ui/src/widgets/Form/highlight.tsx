import { createContext } from 'react'

import styles from './Form.module.css'

/**
 * The text a fold's search holds, for the field headers under it to mark (OptionalFold.tsx). Empty
 * when nothing is being searched, which is every field outside a long fold.
 */
export const HighlightContext = createContext('')

/**
 * `text` with each case-insensitive occurrence of `term` wrapped in a `<mark>`; `text` itself when
 * `term` is blank or absent from it. The characters are not changed, so the accessible name reads the same.
 */
export const highlightText = (text: string, term: string): React.ReactNode => {
  const needle = term.trim().toLowerCase()
  if (!needle) { return text }
  const haystack = text.toLowerCase()
  // Lower-casing can change a string's length (some scripts); then the offsets don't line up, so leave it plain.
  if (haystack.length !== text.length) { return text }
  const parts: React.ReactNode[] = []
  let from = 0
  for (let at = haystack.indexOf(needle); at !== -1; at = haystack.indexOf(needle, from)) {
    if (at > from) { parts.push(text.slice(from, at)) }
    parts.push(<mark className={styles.match} key={at}>{text.slice(at, at + needle.length)}</mark>)
    from = at + needle.length
  }
  if (!parts.length) { return text }
  if (from < text.length) { parts.push(text.slice(from)) }
  return parts
}
