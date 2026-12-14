/**
 * tableServerSort: the sort a Table column asks the DATA SOURCE for (column `sortKey`).
 *
 * The order lives in the URL query (`?sort=<sortKey>&order=asc|desc`), like every other input a page
 * hands its RESTActions: useWidgetQuery turns the query into the request `extras`, so the RESTAction
 * reads `extras.sort` and `extras.order`, orders the rows, and slices the page. A link can name the
 * order, and back/forward step through it.
 */

/** The URL query (and extras) key naming the column's `sortKey` the rows are ordered by. */
export const SERVER_SORT_PARAM = 'sort'

/** The URL query (and extras) key naming the direction: `asc` or `desc`. */
export const SERVER_SORT_ORDER_PARAM = 'order'

/** antd's SortOrder, declared structurally to avoid a deep antd import. */
export type SortOrder = 'ascend' | 'descend' | null

/** The order the URL names: a column's `sortKey` and a direction. */
export type ServerSort = { order: 'ascend' | 'descend'; sortKey: string } | null

/** The sort of a column without `sortKey`, kept in the Table (a sort over the rows on the page). */
export type PageSort = { order: 'ascend' | 'descend'; valueKey: string } | null

/** The order the URL names; no `sort`, or an empty one, is no order. An `order` other than `desc` is ascending. */
export const readServerSort = (searchParams: URLSearchParams): ServerSort => {
  const sortKey = searchParams.get(SERVER_SORT_PARAM)
  if (!sortKey) { return null }
  return { order: searchParams.get(SERVER_SORT_ORDER_PARAM) === 'desc' ? 'descend' : 'ascend', sortKey }
}

/** A copy of the query with the server sort set (or removed, for `null`); every other key is kept. */
export const withServerSort = (searchParams: URLSearchParams, next: ServerSort): URLSearchParams => {
  const params = new URLSearchParams(searchParams)
  params.delete(SERVER_SORT_PARAM)
  params.delete(SERVER_SORT_ORDER_PARAM)
  if (next) {
    params.set(SERVER_SORT_PARAM, next.sortKey)
    params.set(SERVER_SORT_ORDER_PARAM, next.order === 'descend' ? 'desc' : 'asc')
  }
  return params
}

/** The antd `sortOrder` of a column, given the server sort and the page sort in force. */
export const sortOrderOf = (
  column: { sortKey?: string; valueKey: string },
  serverSort: ServerSort,
  pageSort: PageSort,
): SortOrder => {
  if (column.sortKey) { return serverSort?.sortKey === column.sortKey ? serverSort.order : null }
  return pageSort?.valueKey === column.valueKey ? pageSort.order : null
}
