import type { ReactNode } from 'react'

import TimeText from '../../components/TimeText'
import { timeFormOf } from '../../utils/dateFormat'

import styles from './Table.module.css'
import type { Table as WidgetType } from './Table.type'
import { cellHasNoValue } from './tableDimEmpty'
import { cellValue } from './tableRowValues'
import { withSecondary } from './tableSecondary'

type Column = NonNullable<WidgetType['spec']['widgetData']['columns']>[number]
type Row = NonNullable<WidgetType['spec']['widgetData']['dataSource']>[number]

/**
 * The column a stacked column's value moves under (`stackBelow`): the first column that stays, whose cells are plain text (a tag, a
 * number or an embedded widget is no place for a line of words); else the first column that stays.
 */
export const stackHostOf = (kept: Column[], firstRow: Row | undefined): Column | undefined =>
  kept.find((column) => column.stackBelow === undefined && firstRow?.find((cell) => cell.valueKey === column.valueKey)?.kind === 'jsonSchemaType')
  ?? kept.find((column) => column.stackBelow === undefined)

// A stacked value this long (with its label) is no longer a figure beside others: it takes its own line.
const LONG_PART = 28

const textOf = (value: unknown): string => (Array.isArray(value) ? value.join(', ') : String(value))

/**
 * The cell renderer of the column the stacked columns moved under: the cell as it was, then one small muted line per stacked column that
 * holds a value in this row, "<title>: <value>". A stacked cell that carries a second text of its own (`secondaryText`: the "changed" tag
 * beside a value, a muted note) keeps it: the value is drawn by the same function the cell is drawn by (tableSecondary.withSecondary), with its
 * text, colour and variant, so the phone sees the mark the wide table shows. With no stacked column it is the renderer itself, untouched. `visibleWidth` is the width
 * of the table that a reader can see (the container less the pinned column and the cell's padding): the lines wrap inside it, also when
 * another column keeps the table wider than the screen and it scrolls sideways, so no stacked text runs past the visible edge.
 */
export const stackedParts = (
  stacked: Column[],
  render: (value: unknown, row: Row) => ReactNode,
  utcColumns: ReadonlySet<string> = new Set(),
  visibleWidth?: number,
): ((value: unknown, row: Row) => ReactNode) => {
  if (stacked.length === 0) { return render }
  return (value, row) => {
    const parts = stacked.flatMap(({ title, valueKey }) => {
      const cell = row.find((candidate) => candidate.valueKey === valueKey)
      if (!cell || cellHasNoValue(cell)) { return [] }
      // A time column writes its time the way its own cell does (age, ago, moment, date: in the viewer's zone), never the ISO value as it is stored.
      const timeForm = typeof cell.stringValue === 'string' ? timeFormOf(cell.format) : undefined
      const body = timeForm && cell.stringValue
        ? <TimeText form={timeForm} options={utcColumns.has(valueKey) ? { timeZone: 'UTC' } : undefined} value={cell.stringValue} />
        : textOf(cellValue(cell))
      const second = typeof cell.secondaryText === 'string' && cell.secondaryText !== '' ? cell.secondaryText : undefined
      const drawn = second === undefined
        ? body
        : withSecondary({ chipTitle: false, lineTitle: false, main: body, secondaryColor: cell.secondaryColor, secondaryText: second, secondaryVariant: cell.secondaryVariant, sentence: false })
      const length = textOf(cellValue(cell)).length + (title ?? '').length + (second?.length ?? 0)
      return [{ body: drawn, long: !timeForm && length > LONG_PART, second: second !== undefined, title, valueKey }]
    })
    if (parts.length === 0) { return render(value, row) }
    return (
      <div className={styles.stackedCell}>
        {render(value, row)}
        <div className={styles.stackedParts} style={visibleWidth === undefined ? undefined : { maxInlineSize: visibleWidth }}>
          {parts.map(({ body, long, second, title, valueKey }) => {
            const className = long ? `${styles.stackedPart} ${styles.stackedPartLong}` : styles.stackedPart
            // A value with its second text is a block (withSecondary draws a div), so its line is a div; a plain one stays the span it was.
            return second
              ? <div className={className} key={valueKey}>{title}: {body}</div>
              : <span className={className} key={valueKey}>{title}: {body}</span>
          })}
        </div>
      </div>
    )
  }
}
