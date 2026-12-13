import { describe, expect, it } from 'vitest'

import { wrappedColumns, wrappedPositions, wrappedRows, wrappedSize } from './wrappedLayout'

const geometry = { nodeSize: [180, 56] as [number, number], spacing: { nodesep: 16, ranksep: 32 } }

describe('wrappedLayout', () => {
  it('columns: as many cards as the room holds with a gap between, and never fewer than one', () => {
    expect(wrappedColumns(356, 180, 16)).toBe(1)
    expect(wrappedColumns(376, 180, 16)).toBe(2)
    expect(wrappedColumns(100, 180, 16)).toBe(1)
  })

  it('rows: the last may be short', () => {
    expect(wrappedRows(6, 3)).toBe(2)
    expect(wrappedRows(7, 3)).toBe(3)
  })

  it('size: the gap between cards, across and down (a wrapped set has no ranks, so no rank gap)', () => {
    expect(wrappedSize(6, 3, geometry)).toEqual([3 * 180 + 2 * 16, 2 * 56 + 16])
    // fewer cards than columns: only as wide as the cards
    expect(wrappedSize(2, 5, geometry)).toEqual([2 * 180 + 16, 56])
    expect(wrappedSize(0, 3, geometry)).toEqual([0, 0])
  })

  it('positions: reading order, the first card\'s centre at the origin', () => {
    expect(wrappedPositions(['a', 'b', 'c', 'd'], 3, geometry)).toEqual({
      a: [0, 0],
      b: [196, 0],
      c: [392, 0],
      d: [0, 72],
    })
  })
})
