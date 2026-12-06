import { Typography } from 'antd'
import { type KeyboardEvent, useId, useState } from 'react'

import { useTranslation } from '../../i18n'

import styles from './Descriptions.module.css'

export type Line = { text: string; note?: string }

/** One `<li>`: the line's text, and its note under it as secondary text the line is described by. */
const LineItem = ({ line }: { line: Line }) => {
  const noteId = useId()
  return (
    <li aria-describedby={line.note ? noteId : undefined} className={styles.line}>
      {line.text}
      {line.note ? <Typography.Text className={styles.lineNote} id={noteId} type='secondary'>{line.note}</Typography.Text> : null}
    </li>
  )
}

/**
 * An item's value as a list of lines (`lines`): a real `<ul>`, one `<li>` per line. Past `foldAfter`
 * lines the rest folds behind a text link, "and N more" then "Show fewer", that grows the list in
 * place: no scroll box, and the folded lines are not mounted until it is opened.
 *
 * Everything is a React text child. The text is never read as HTML or markdown, and the time-token
 * pass (`{moment:...}`) does not run on it, so a unit like `{requests}/s` shows as written.
 */
const LinesValue = ({ foldAfter, lines }: { foldAfter?: number; lines: Line[] }) => {
  const { t } = useTranslation()
  const [open, setOpen] = useState(false)
  const moreId = useId()
  const folds = foldAfter !== undefined && lines.length > foldAfter
  const shown = folds ? lines.slice(0, foldAfter) : lines
  const rest = folds ? lines.slice(foldAfter) : []

  const toggle = () => setOpen((current) => !current)
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter' || event.key === ' ') {
      // Space would scroll the page, and Enter on a link without an href does nothing by itself.
      event.preventDefault()
      toggle()
    }
  }

  return (
    <>
      <ul className={styles.lines}>
        {shown.map((line, index) => <LineItem key={index} line={line} />)}
      </ul>
      {folds ? (
        <>
          <Typography.Link
            aria-controls={moreId}
            aria-expanded={open}
            className={styles.fold}
            onClick={toggle}
            onKeyDown={onKeyDown}
            role='button'
            tabIndex={0}
          >
            {open ? t('app.widgets.descriptions.fewer') : t('app.widgets.descriptions.more', { count: rest.length })}
          </Typography.Link>
          {open ? (
            <ul className={styles.lines} id={moreId}>
              {rest.map((line, index) => <LineItem key={index} line={line} />)}
            </ul>
          ) : null}
        </>
      ) : null}
    </>
  )
}

export default LinesValue
