import type { ReactNode } from 'react'

import TimeText from '../../components/TimeText'
import { timeFormOf } from '../../utils/dateFormat'
import styles from './Table.module.css'
import type { Table as WidgetType } from './Table.type'
import { cellHasNoValue } from './tableDimEmpty'
import { cellValue } from './tableRowValues'

type Column = NonNullable<WidgetType['spec']['widgetData']['columns']>[number]
type Row = NonNullable<WidgetType['spec']['widgetData']['dataSource']>[number]

/**
 * The column a stacked column's value moves under (`stackBelow`): the first column that stays, whose cells are plain text (a tag, a
 * number or an embedded widget is no place for a line of words); else the first column that stays.
 */
export const stackHostOf = (kept: Column[], firstRow: Row | undefined): Column | undefined =>
  kept.find((column) => column.stackBelow === undefined && firstRow?.find((cell) => cell.valueKey === column.valueKey)?.kind === 'jsonSchemaType')
  ?? kept.find((column) => column.stackBelow === undefined)

const textOf = (value: unknown): string => (Array.isArray(value) ? value.join(', ') : String(value))

/**
 * The cell renderer of the column the stacked columns moved under: the cell as it was, then one small muted line per stacked column that
 * holds a value in this row, "<title>: <value>". With no stacked column it is the renderer itself, untouched.
 */
export const stackedParts = (
  stacked: Column[],
  render: (value: unknown, row: Row) => ReactNode,
  utcColumns: ReadonlySet<string> = new Set(),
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
      return [{ body, title, valueKey }]
    })
    if (parts.length === 0) { return render(value, row) }
    return (
      <div className={styles.stackedCell}>
        {render(value, row)}
        {parts.map(({ body, title, valueKey }) => (
          <span className={styles.stackedPart} key={valueKey}>{title}: {body}</span>
        ))}
      </div>
    )
  }
}
