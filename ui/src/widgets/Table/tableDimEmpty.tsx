import type { ReactNode } from 'react'

import styles from './Table.module.css'
import type { Table as WidgetType } from './Table.type'
import { cellValue } from './tableRowValues'
import { isBlank } from './tableSorting'

type Row = NonNullable<WidgetType['spec']['widgetData']['dataSource']>[number]
type Cell = Row[number]

/**
 * Whether a cell holds no value, for a column that dims its empty cells (`dimEmpty`). Only the kinds that
 * are a value can be empty: a gauge, a meter, a span, an icon or an embedded widget is drawn from other
 * fields, so it is never dimmed. A missing cell, an empty or placeholder string ("-", "—", "n/a", "null"),
 * an empty array and a `conditions` list with no entry are.
 */
export const cellHasNoValue = (cell: Cell | undefined): boolean => {
  if (!cell) { return true }
  if (cell.kind === 'conditions') {
    try {
      const parsed: unknown = JSON.parse(cell.stringValue ?? '[]')
      return !Array.isArray(parsed) || parsed.length === 0
    } catch { return true }
  }
  if (cell.kind !== 'jsonSchemaType' && cell.kind !== 'tag' && cell.kind !== undefined) { return false }
  const value = cellValue(cell)
  if (Array.isArray(value)) { return value.length === 0 }
  return isBlank(value as boolean | number | string | null | undefined)
}

/** Whether every row of a column holds no value in it: the column carries nothing at all. */
export const columnHasNoValues = (rows: Row[], valueKey: string): boolean => (
  rows.length > 0 && rows.every((row) => cellHasNoValue(row.find((cell) => cell.valueKey === valueKey)))
)

/** The cell's node, muted where the cell holds no value; as it is otherwise. */
export const dimmedIfEmpty = (node: ReactNode, cell: Cell | undefined): ReactNode => (
  cellHasNoValue(cell) ? <span className={styles.dimmed}>{node}</span> : node
)

/** A column with `dimEmpty` draws a cell that holds no value in the muted ink; a column without it is untouched. */
export const dimEmptyCells = (dimEmpty: boolean | undefined, valueKey: string, render: (value: unknown, row: Row) => ReactNode): ((value: unknown, row: Row) => ReactNode) => (
  dimEmpty
    ? (value, row) => dimmedIfEmpty(render(value, row), row.find((candidate) => candidate.valueKey === valueKey))
    : render
)

/** The header's node, muted where the whole column is empty. */
export const dimmedHeader = (node: ReactNode): ReactNode => <span className={styles.dimmedHeader}>{node}</span>
