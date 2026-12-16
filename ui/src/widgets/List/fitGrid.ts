import type { ListGridType } from 'antd/es/list'

const COLUMN_KEYS = ['column', 'xs', 'sm', 'md', 'lg', 'xl', 'xxl'] as const

/**
 * A grid never has more columns than it has entries. With two entries in a three-column grid the cards take the width that is
 * there (two columns); with one entry, the whole row. Every column count of the grid (`column` and each breakpoint's) is held to the
 * number of entries drawn, so a width that gave three columns gives two, and a one-column width (a phone) stays one. An empty list
 * has nothing to size and keeps the grid as it is.
 */
const fitGrid = (grid: ListGridType | undefined, entries: number): ListGridType | undefined => {
  if (!grid || entries < 1) { return grid }
  const fitted = { ...grid }
  for (const key of COLUMN_KEYS) {
    const value = fitted[key]
    if (typeof value === 'number' && value > entries) { fitted[key] = entries }
  }
  return fitted
}

export default fitGrid
