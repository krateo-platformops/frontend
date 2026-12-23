import type { ReactNode } from 'react'

import type { TableRow } from './tableSorting'
import TableCellLink from './TableCellLink'

/**
 * A cell's own `href` makes the cell's content a link (TableCellLink): one rule for every kind, like the tooltip.
 * A cell without one gets the node back untouched. `go` takes an in-app route through the router.
 */
export const withCellLink = (
  valueKey: string,
  render: (value: unknown, row: TableRow) => ReactNode,
  go: (path: string) => void,
) => (value: unknown, row: TableRow): ReactNode => {
  const node = render(value, row)
  const href = row.find((candidate) => candidate.valueKey === valueKey)?.href

  return href ? <TableCellLink go={go} href={href}>{node}</TableCellLink> : node
}
