import { Fragment, type ReactNode } from 'react'

/**
 * Where an email address may break in a wrapped cell: after its "@" and after each "." of its domain, so a narrow column
 * reads "Jane.Doe@ / example.com" and not "Jane.Doe@exam / ple.com". A run longer than the column still breaks inside, as
 * `overflow-wrap: anywhere` has it; this only adds the places it should prefer. The text is not changed.
 *
 * Returns the text cut at those places (one piece when there is none), the pieces to be joined by a `<wbr>`.
 */
export const withBreaks = (text: string): string[] => {
  const cuts: number[] = []
  for (const token of text.matchAll(/\S+/g)) {
    const at = token[0].indexOf('@', 1)
    if (at < 0) { continue }
    // after the "@", then after each "." that has more of the domain after it
    cuts.push(token.index + at + 1)
    for (let index = at + 1; index < token[0].length - 1; index += 1) {
      if (token[0][index] === '.') { cuts.push(token.index + index + 1) }
    }
  }
  return [0, ...cuts].map((from, index, all) => text.slice(from, all[index + 1]))
}

/** The text with a `<wbr>` at each of those places. */
export const breakable = (text: string): ReactNode => {
  const pieces = withBreaks(text)
  return pieces.length === 1
    ? text
    : pieces.map((piece, index) => <Fragment key={index}>{index > 0 && <wbr />}{piece}</Fragment>)
}
