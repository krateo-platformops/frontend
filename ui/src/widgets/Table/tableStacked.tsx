import type { CSSProperties, ReactNode } from 'react'

import styles from './Table.module.css'
import type { Table as WidgetType } from './Table.type'
import { cellHasNoValue } from './tableDimEmpty'
import { cellValue } from './tableRowValues'

type Column = NonNullable<WidgetType['spec']['widgetData']['columns']>[number]
type Row = NonNullable<WidgetType['spec']['widgetData']['dataSource']>[number]

/**
 * The column the stacked columns move under (`stackBelow`): the first column that stays, whose cells are plain text (a tag, a
 * number or an embedded widget is no place for a line of words); else the first column that stays.
 */
export const stackHostOf = (kept: Column[], firstRow: Row | undefined): Column | undefined =>
  kept.find((column) => column.stackBelow === undefined && firstRow?.find((cell) => cell.valueKey === column.valueKey)?.kind === 'jsonSchemaType')
  ?? kept.find((column) => column.stackBelow === undefined)

/**
 * The columns a table of this width draws, the ones that left it (a column with `stackBelow` while the table is narrower than that many px;
 * a width not yet measured stacks nothing; an `exportOnly` column is for the export alone and is neither), and the column they move under.
 */
export const splitStacked = <T extends Column>(all: T[], width: number, firstRow: Row | undefined) => {
  const isStacked = (column: T) => column.stackBelow !== undefined && width > 0 && width < column.stackBelow
  const stackedColumns = all.filter((column) => !column.exportOnly && isStacked(column))
  const columns = all.filter((column) => !column.exportOnly && !isStacked(column))
  return { columns, stackHost: stackedColumns.length > 0 ? stackHostOf(columns, firstRow) : undefined, stackedColumns }
}

// A stacked value this long (with its label) is no longer a figure beside others: it takes its own line.
const LONG_PART = 28

const textOf = (value: unknown): string => (Array.isArray(value) ? value.join(', ') : String(value))

/** A column that left the table, with the renderer of its cells: the one the column would have been drawn with. */
export type StackedColumn = { column: Column; render: (value: unknown, row: Row) => ReactNode }

/**
 * The cell renderer of the column the stacked columns moved under: the cell as it was, then one small line per stacked column that holds
 * a value in this row, "<title>: <value>". The value is drawn by the stacked column's own renderer, so the phone sees what the wide table
 * shows: a tag stays a tag, a link a link, a time in the viewer's zone, a second text (`secondaryText`: the "changed" mark beside a value,
 * a muted note) under or beside it, a sentence wraps. With no stacked column it is the renderer itself, untouched. `visibleWidth` is the
 * width of the table that a reader can see (the container less the pinned column and the cell's padding): the lines wrap inside it, also
 * when another column keeps the table wider than the screen and it scrolls sideways, so no stacked text runs past the visible edge.
 */
export const stackedParts = (
  stacked: StackedColumn[],
  render: (value: unknown, row: Row) => ReactNode,
  visibleWidth?: number,
): ((value: unknown, row: Row) => ReactNode) => {
  if (stacked.length === 0) { return render }
  return (value, row) => {
    const parts = stacked.flatMap(({ column: { title, valueKey }, render: renderStacked }) => {
      const cell = row.find((candidate) => candidate.valueKey === valueKey)
      if (!cell || cellHasNoValue(cell)) { return [] }
      const length = textOf(cellValue(cell)).length + (title ?? '').length + (cell.secondaryText?.length ?? 0)
      // A tag or a time is a short figure; a sentence (a text this long, or a second text) takes its line.
      const long = cell.kind !== 'tag' && cell.format === undefined && length > LONG_PART
      return [{ body: renderStacked(cellValue(cell), row), long, title, valueKey }]
    })
    if (parts.length === 0) { return render(value, row) }
    return (
      // The visible width also bounds the cell's `secondaryLines` (Table.module.css), which wrap inside it.
      <div className={styles.stackedCell} style={visibleWidth === undefined ? undefined : { '--stacked-width': `${visibleWidth}px` } as CSSProperties}>
        {render(value, row)}
        <div className={styles.stackedParts} style={visibleWidth === undefined ? undefined : { maxInlineSize: visibleWidth }}>
          {parts.map(({ body, long, title, valueKey }) => (
            <div className={long ? `${styles.stackedPart} ${styles.stackedPartLong}` : styles.stackedPart} key={valueKey}>
              <span>{title}:</span>
              {' '}
              {body}
            </div>
          ))}
        </div>
      </div>
    )
  }
}
