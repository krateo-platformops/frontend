import type { ReactNode } from 'react'

import styles from './HighlightedText.module.css'

/**
 * `text` with each case-insensitive occurrence of `term` wrapped in a `<mark>`; `text` itself (the very string)
 * when `term` is blank or absent from it. Text stays text: the term and the text are compared as strings, never
 * read as a pattern or as markup, so `.*`, `(` and `<b>` match only themselves. The characters are not changed,
 * so the accessible name reads the same.
 *
 * Case is folded one code point at a time and each folded unit is mapped back to the code point it came from, so
 * a letter whose lower case is longer than itself (a dotted capital I) or a character outside the BMP cannot
 * move the offsets, and a match never splits a code point.
 */
export const highlightText = (text: string, term: string | undefined): ReactNode => {
  const needle = (term ?? '').trim().toLowerCase()
  if (!needle || !text) { return text }
  let folded = ''
  const origin: number[] = []
  const end: number[] = []
  for (let index = 0; index < text.length;) {
    const point = text.codePointAt(index) ?? 0
    const unit = String.fromCodePoint(point)
    const next = index + unit.length
    const lower = unit.toLowerCase()
    for (let at = 0; at < lower.length; at += 1) {
      origin.push(index)
      end.push(next)
    }
    folded += lower
    index = next
  }
  const parts: ReactNode[] = []
  let from = 0
  for (let at = folded.indexOf(needle); at !== -1; at = folded.indexOf(needle, at + needle.length)) {
    const start = origin[at]
    const stop = end[at + needle.length - 1]
    // A match that begins inside a code point's folded run, or ends in one, would split it: not a match.
    if (start < from || (at > 0 && origin[at - 1] === start) || (at + needle.length < folded.length && origin[at + needle.length] === origin[at + needle.length - 1])) { continue }
    if (start > from) { parts.push(text.slice(from, start)) }
    parts.push(<mark className={styles.match} key={start}>{text.slice(start, stop)}</mark>)
    from = stop
  }
  if (!parts.length) { return text }
  if (from < text.length) { parts.push(text.slice(from)) }
  return parts
}
