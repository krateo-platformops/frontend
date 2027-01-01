import { useMemo } from 'react'

/**
 * The `rowKey` of a VIRTUAL table: each row's place in the data source. A row is an array of cells and names nothing of its own, so without this
 * antd finds no key and every row answers to the same one. The virtual list keeps the height of its rows by key, so one height stood for all of
 * them: with rows of unequal height (columns stacked under the first one, a second line) each measurement changed which rows were drawn, those
 * changed the height again, and the page never came to rest. The place is taken from the whole data source, so a row keeps its key, and its
 * height, when the rows are filtered or sorted in the browser. A row that is not in the data source (a copy of one) gets a key no other row has.
 */
export const useRowKey = <Row extends object>(rows: Row[] | undefined): ((row: Row) => string) => useMemo(() => {
  const keys = new Map(rows?.map((row, index) => [row, String(index)]))
  return (row) => {
    const key = keys.get(row) ?? `other-${keys.size}`
    keys.set(row, key)
    return key
  }
}, [rows])
