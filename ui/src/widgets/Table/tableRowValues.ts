import type { Table as WidgetType } from './Table.type'

type Row = NonNullable<WidgetType['spec']['widgetData']['dataSource']>[number]
type Cell = Row[number]

/**
 * A cell's value as its data carries it: the typed field a `jsonSchemaType` cell declares
 * (numberValue for a number or integer, decimalValue, booleanValue, arrayValue), else its
 * stringValue — which is also what every other kind (tag, bar, icon, conditions) carries. A cell
 * with none (a `widget` cell, an empty one) has no value.
 */
export const cellValue = (cell: Cell): unknown => {
  const byType: Record<string, unknown> = {
    array: cell.arrayValue,
    boolean: cell.booleanValue,
    decimal: cell.decimalValue,
    integer: cell.numberValue,
    number: cell.numberValue,
  }
  const typed = cell.kind === 'jsonSchemaType' && cell.type ? byType[cell.type] : undefined
  return typed ?? cell.stringValue
}

/**
 * A Table row as the payload a `rowActions` entry fires with (#700): `{ [valueKey]: value }` for
 * each cell that has a value. List hands its actions the row's data object; a Table row is an
 * array of cells, and this is the same row keyed the way its own `rowNavigateTo` addresses it — so
 * an action path of `/compositions/${ns}/${name}` reads the row's `ns` and `name` cells.
 *
 * A cell that has a `stringValueKey` also hands over that key and its `stringValueParams` as `<valueKey>Key` and `<valueKey>Params`, so an action can read the
 * words of a cell the row already shows (a drawer's `titleKeyField` / `titleParamsField`). Nothing is added to what the table shows, and a column of
 * that name keeps its own value.
 */
export const tableRowValues = (row: Row): Record<string, unknown> => {
  const values: Record<string, unknown> = {}
  for (const cell of row) {
    const value = cellValue(cell)
    if (value !== undefined) { values[cell.valueKey] = value }
  }
  for (const cell of row) {
    const key = typeof cell.stringValueKey === 'string' ? cell.stringValueKey.trim() : ''
    if (key === '') { continue }
    if (!(`${cell.valueKey}Key` in values)) { values[`${cell.valueKey}Key`] = key }
    if (cell.stringValueParams !== undefined && !(`${cell.valueKey}Params` in values)) { values[`${cell.valueKey}Params`] = cell.stringValueParams }
  }
  return values
}
