import type { ReactNode } from 'react'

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
): ((value: unknown, row: Row) => ReactNode) => {
  if (stacked.length === 0) { return render }
  return (value, row) => {
    const parts = stacked.flatMap(({ title, valueKey }) => {
      const cell = row.find((candidate) => candidate.valueKey === valueKey)
      return !cell || cellHasNoValue(cell) ? [] : [{ text: textOf(cellValue(cell)), title, valueKey }]
    })
    if (parts.length === 0) { return render(value, row) }
    return (
      <div className={styles.stackedCell}>
        {render(value, row)}
        {parts.map(({ text, title, valueKey }) => (
          <span className={styles.stackedPart} key={valueKey}>{title}: {text}</span>
        ))}
      </div>
    )
  }
}
