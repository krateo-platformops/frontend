import { Tag } from 'antd'
import type { CSSProperties, ReactNode } from 'react'

import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import { getTagStyle, resolveTextColor } from '../../theme/palette'

import styles from './Table.module.css'

export type SecondaryVariant = 'chip' | 'inline' | 'line' | 'note' | 'tag'

/**
 * A cell's value with its `secondaryText` (the value is `main`, drawn by the caller):
 * - `line` (the default): a muted, small second line under the value;
 * - `note`: the same second line, in the page's own text font (a sentence, not a code-like value: "Billed only once the price list includes it.");
 * - `chip`: beside the value on one line, as a small bordered mono chip;
 * - `tag`: beside the value, as a Tag (a "changed" mark next to a name), coloured by `secondaryColor` (gray when absent);
 * - `inline`: after the value on the same line, a middle dot between (a tag, then its time: "OK · 14 Dec, 04:30").
 * The text may hold time tokens (`{moment:<ISO>}`, utils/timeTokens), which the browser writes as times in the viewer's zone, the
 * full date on hover. `secondaryColor` (a palette name) is the colour of the text, as `color` is of the value.
 */
export const withSecondary = ({ chipTitle, lineTitle, main, mainTitle, secondaryColor, secondaryText, secondaryVariant, sentence }: {
  /** The full text on a chip, where the table truncates and the cell has no tooltip of its own. */
  chipTitle: boolean
  /** The full text on the second line, where the cell has no tooltip of its own. */
  lineTitle: boolean
  main: ReactNode
  /** The full text of the value, on its line (a truncating table, no tooltip of its own). */
  mainTitle?: string
  secondaryColor?: string
  secondaryText: string
  secondaryVariant?: SecondaryVariant
  /** The second line is a sentence: it wraps. */
  sentence: boolean
}): ReactNode => {
  const text = withTimeTokens(secondaryText)
  // A text with a time token has no plain text to title it with: the time carries its own date on hover.
  const title = typeof text === 'string' ? secondaryText : undefined
  const style: CSSProperties | undefined = secondaryColor ? { color: resolveTextColor(secondaryColor) } : undefined
  if (secondaryVariant === 'chip') {
    return (
      <div className={styles.nameChip}>
        <span className={styles.chipMain}>{main}</span>
        <span className={styles.chip} style={style} title={chipTitle ? title : undefined}>{text}</span>
      </div>
    )
  }
  if (secondaryVariant === 'tag') {
    return (
      <div className={styles.nameChip}>
        <span className={styles.chipMain}>{main}</span>
        <Tag className={styles.tagCell} style={getTagStyle(secondaryColor ?? 'gray')} title={chipTitle ? title : undefined}>{text}</Tag>
      </div>
    )
  }
  if (secondaryVariant === 'inline') {
    return (
      <div className={styles.inlineSecondary}>
        <span className={styles.chipMain}>{main}</span>
        <span aria-hidden className={styles.inlineDot}>·</span>
        <span className={styles.inlineText} style={style} title={lineTitle ? title : undefined}>{text}</span>
      </div>
    )
  }
  return (
    <div className={styles.twoLines}>
      <span className={styles.lineMain} title={mainTitle}>{main}</span>
      <span className={`${styles.lineSecondary}${secondaryVariant === 'note' ? ` ${styles.lineNote}` : ''}${sentence ? ` ${styles.sentence}` : ''}`} style={style} title={lineTitle ? title : undefined}>{text}</span>
    </div>
  )
}

/** At most this many `secondaryLines` entries are read, whatever the cell sends. */
export const MAX_SECONDARY_LINES = 5

export interface SecondaryLine { text?: string }

/**
 * The muted lines under a string cell (`secondaryLines`, `secondaryLinesMax`): each entry one line, in order; entries beyond the max become one "+n" line
 * (`more`, the catalog's "+{n}") whose title lists the hidden texts one per line. An entry with no text is dropped; no entries, nothing is drawn. Each line
 * carries its full text as its title; it is cut with an ellipsis on a wide table and wraps on a phone (Table.module.css `.stackedCell .lineOne`).
 */
export const secondaryLinesNode = (entries: readonly SecondaryLine[] | undefined, max: number | undefined, more: (hidden: number) => string): ReactNode => {
  const texts = (entries ?? []).slice(0, MAX_SECONDARY_LINES).map((entry) => entry.text?.trim() ?? '').filter((text) => text !== '')
  if (texts.length === 0) { return null }
  const shown = max === undefined ? texts.length : Math.max(0, Math.min(Math.trunc(max), MAX_SECONDARY_LINES))
  const hidden = texts.slice(shown)
  return (
    <div className={styles.linesBlock}>
      {texts.slice(0, shown).map((text, index) => <span className={styles.lineOne} key={`${index}-${text}`} title={text}>{text}</span>)}
      {hidden.length > 0 && <span className={styles.lineOne} title={hidden.join('\n')}>{more(hidden.length)}</span>}
    </div>
  )
}
