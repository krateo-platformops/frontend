import { Fragment, type ReactNode } from 'react'

/**
 * Where an email address may break in a wrapped cell: after its "@", so a narrow column reads "Jane.Doe@ / example.com" and not
 * "Jane.Doe@exam / ple.com". The domain stays whole where it fits; a domain longer than the column still breaks inside it, as
 * `overflow-wrap: anywhere` has it. The text is not changed.
 *
 * With `paths` it is cut after each slash and dot that a word follows as well, not the point inside a number (a stacked address).
 *
 * Returns the text cut after each "@" that has a name before it (one piece when there is none), the pieces to be joined by a `<wbr>`.
 */
export const withBreaks = (text: string, paths = false): string[] => {
  const cuts: number[] = []
  for (const token of text.matchAll(/\S+/g)) {
    const at = token[0].indexOf('@', 1)
    if (at >= 0 && at < token[0].length - 1) { cuts.push(token.index + at + 1) }
    // `paths`: an address or a path also breaks after each slash and dot that a word follows, so it parts there before it parts inside a word.
    if (paths) {
      for (const mark of token[0].matchAll(/\/(?=[^\s./])|(?<![0-9])\.(?=[^\s./])|\.(?=[^\s./0-9])/g)) {
        cuts.push(token.index + mark.index + 1)
      }
    }
  }
  return [0, ...new Set(cuts.sort((first, second) => first - second))].map((from, index, all) => text.slice(from, all[index + 1]))
}

/** The text with a `<wbr>` at each of those places. */
export const breakable = (text: string, paths = false): ReactNode => {
  const pieces = withBreaks(text, paths)
  return pieces.length === 1
    ? text
    : pieces.map((piece, index) => <Fragment key={index}>{index > 0 && <wbr />}{piece}</Fragment>)
}
