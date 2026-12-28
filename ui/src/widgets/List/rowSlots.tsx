import { Typography } from 'antd'
import type { ReactNode } from 'react'

import { highlightText } from '../../components/HighlightedText'
import TimeText from '../../components/TimeText'
import { withTimeTokens } from '../../components/TimeText/withTimeTokens'
import { hasTimeTokens, timeTokensAsText } from '../../utils/timeTokens'

import type { ItemTemplate, ResolvedRow, RowSlot } from './itemTemplate'
import styles from './ListView.module.css'

/**
 * A text slot's text: its time tokens written as times (components/TimeText/withTimeTokens) or, when it has none and the
 * template names a `highlightTerm`, each occurrence of the term marked (components/HighlightedText). A text holding a time
 * token is not marked: the token is rewritten, so the term would be matched against the markup's source, not what is read.
 */
/** The term to mark in a slot: the row's, in the slots `highlightSlots` names. */
export const termFor = (row: ResolvedRow, slot: RowSlot): string | undefined => (row.highlightSlots.includes(slot) ? row.highlightTerm : undefined)

export const textNode = (text: string, term: string | undefined): ReactNode => {
  const node = withTimeTokens(text)
  return term && typeof node === 'string' ? highlightText(node, term) : node
}

/**
 * `itemTemplate.ellipsis`: a row's text on one line, the whole of it in a tooltip (P19). A list of
 * incidents titled by their root cause, or of events titled by their message, was a column of
 * 200-character sentences; one line each keeps the list scannable and loses nothing.
 */
export const oneLine = (text: string | undefined, ellipsis: boolean | undefined, type?: 'secondary', term?: string) => {
  if (!text) { return undefined }
  const node = textNode(text, term)
  if (!ellipsis) { return node }
  return <Typography.Text className={styles.oneLine} ellipsis={{ tooltip: node }} type={type}>{node}</Typography.Text>
}

/**
 * A slot's text, with the full date on hover and focus when the template wrote it in a time form
 * (`formats`, utils/dateFormat), or where it holds a time token in a sentence (`Opened {ago:{openedAt}}`,
 * components/TimeText/withTimeTokens). Text without one is its text, as before.
 */
export const slotNode = (row: ResolvedRow, slot: RowSlot): ReactNode => {
  const time = row.times[slot]
  return time ? <TimeText form={time.form} value={time.value}>{row[slot]}</TimeText> : textNode(row[slot], termFor(row, slot))
}

/** `oneLine` for a slot: a time is short and carries its own tooltip, so it is never ellipsized. */
export const slotLine = (row: ResolvedRow, slot: RowSlot, ellipsis: boolean | undefined, type?: 'secondary') => (
  row.times[slot] ? slotNode(row, slot) : oneLine(row[slot], ellipsis, type, termFor(row, slot))
)

/** The line under a row's title: `subPrimaryText`, as a reference pill when the template says so. */
export const subPrimaryNode = (row: ResolvedRow, template: ItemTemplate) => (
  row.subPrimaryText && template.subPrimaryTextMono
    ? <span className={styles.refPill}>{row.subPrimaryText}</span>
    : slotLine(row, 'subPrimaryText', template.ellipsis, 'secondary')
)

/** A text with its time tokens written as words, for where only text goes (a title, a label read aloud): never `{date:2026-12-12}`. */
const plainText = (text: string): string => (hasTimeTokens(text) ? timeTokensAsText(text) : text)

/**
 * A slot's text in a tag, a badge or a bar label, on one line, the whole of it in the element's title
 * (P19, as Table's tag cells do): a value longer than its box ends in an ellipsis, it is not cut at the
 * edge or hidden behind a scroll. A time carries its own tooltip, so it takes no title.
 */
export const clipped = (row: ResolvedRow, slot: RowSlot) => {
  const node = slotNode(row, slot)
  return node ? <span className={styles.clipped} title={row.times[slot] ? undefined : plainText(row[slot])}>{node}</span> : node
}

/** A pill's own text (a second pill, `extraTag`): its time tokens written as times, the plain words in its title, on one line like `clipped`. */
export const clippedText = (text: string) => <span className={styles.clipped} title={plainText(text)}>{withTimeTokens(text)}</span>

/**
 * A row's title with its joined part (`subPrimaryPlacement: inline`): the two on one line, after a middle dot. With no joined part
 * the title is the title, exactly as it was.
 */
export const joinedTitle = (title: ReactNode, joined: ReactNode): ReactNode => (joined ? <>{title}<span className={styles.joiner}> · {joined}</span></> : title)

/** `subSecondaryPlacement: detail`: every row of the list draws its end text on the title's line, with or without a detail line, so the rows read alike. */
export const isDetailRow = (_row: ResolvedRow, template: ItemTemplate): boolean => template.subSecondaryPlacement === 'detail'

/**
 * A default row's description block: `below` (`subPrimaryText`), then `subSecondaryText` where the template puts it under: `left` as a plain
 * line, `detail` as the detail line (smaller, after an arrow that is not read, in the message's own ink).
 */
export const rowDescription = (row: ResolvedRow, template: ItemTemplate, below: ReactNode): ReactNode => {
  const line = slotLine(row, 'subSecondaryText', template.ellipsis, 'secondary')
  if (isDetailRow(row, template)) {
    if (!row.subSecondaryText) { return below }
    return (
      <>
        {below}
        <div className={styles.detailLine}>
          <span aria-hidden='true' className={styles.detailArrow}>↳</span>
          <span className={styles.detailText}>{line}</span>
        </div>
      </>
    )
  }
  return template.subSecondaryPlacement === 'left' && row.subSecondaryText ? <>{below}<div>{line}</div></> : below
}

/** A detail row's title with its end text (a date, a tag, a link) on the same line; the row's text then runs to its edge below. */
export const titleWithEnd = (title: ReactNode, end: ReactNode): ReactNode => (
  end ? <div className={styles.titleLine}><span className={styles.titleText}>{title}</span>{end}</div> : title
)
