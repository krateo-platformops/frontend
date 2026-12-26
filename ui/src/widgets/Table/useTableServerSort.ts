import type { TableProps } from 'antd'
import { useState } from 'react'
import { useSearchParams } from 'react-router'

import { useAddressParams } from '../../hooks/useAddressParams'
import type { AppMessageKey } from '../../i18n'
import type { ServerPagination } from '../../types/Widget'

import type { Table as WidgetType } from './Table.type'
import { type PageSort, readServerSort, type ServerSort, withServerSort } from './tableServerSort'

type Columns = WidgetType['spec']['widgetData']['columns']
type Row = NonNullable<WidgetType['spec']['widgetData']['dataSource']>[number]

/**
 * SERVER SORT (column `sortKey`): the order lives in the URL (`sort`, `order`), which useWidgetQuery sends as `extras`, so
 * the data source orders the rows. A page sort (a column without `sortKey`) is local state. The Table owns both because antd
 * treats any column with a `sortOrder` as controlled and ignores the others, so a mixed table would otherwise lose its page
 * sorts.
 *
 * A header click is reported with the pager's own changes, told apart by `extra.action`. A server-sorted column writes the
 * order into the URL and sends the pager back to page 1 (page 4 of a new order is not where the reader was); a page-sorted
 * column keeps its order here. Either one drops the other, so exactly one order is ever in force.
 */
export const useTableServerSort = ({ columns, serverPagination, t }: {
  columns: Columns
  serverPagination: ServerPagination | undefined
  t: (key: AppMessageKey, params?: Record<string, string | number>) => string
}) => {
  const [searchParams] = useSearchParams()
  const writeParams = useAddressParams()
  const [pageSort, setPageSort] = useState<PageSort>(null)
  const urlSort = readServerSort(searchParams)
  // An order the URL names for a key no column here has (a link from elsewhere) is not this Table's.
  const serverSort: ServerSort = urlSort && columns.some((column) => column.sortKey === urlSort.sortKey) ? urlSort : null
  const hasServerSort = columns.some((column) => column.sortKey)

  const clearServerSort = () => {
    writeParams((prev) => withServerSort(prev, null))
    serverPagination?.setPage(1)
  }
  const onSortChange: NonNullable<TableProps<Row>['onChange']> = (_pagination, _filters, sorter, extra) => {
    if (extra.action !== 'sort') { return }
    const { field, order } = Array.isArray(sorter) ? (sorter[0] ?? {}) : sorter
    const next = order ?? null
    // A third click turns the order off, and antd then names no column: the order in force is the one cleared.
    if (!next) {
      setPageSort(null)
      if (serverSort) { clearServerSort() }
      return
    }
    const column = columns.find((candidate) => candidate.valueKey === field)
    if (!column) { return }
    if (column.sortKey) {
      setPageSort(null)
      writeParams((prev) => withServerSort(prev, { order: next, sortKey: column.sortKey! }))
      serverPagination?.setPage(1)
    } else {
      setPageSort({ order: next, valueKey: column.valueKey })
      if (serverSort) { clearServerSort() }
    }
  }
  // What a screen reader hears when the order changes: the rows are re-fetched, so nothing else says so.
  const sortedColumn = serverSort ? columns.find((column) => column.sortKey === serverSort.sortKey) : undefined
  const sortAnnouncement = sortedColumn && serverSort
    ? t(serverSort.order === 'descend' ? 'app.widgets.table.sorted-descending' : 'app.widgets.table.sorted-ascending', { column: sortedColumn.title })
    : ''
  return { hasServerSort, onSortChange, pageSort, serverSort, sortAnnouncement }
}
