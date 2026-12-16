import { describe, expect, it } from 'vitest'

import fitGrid from './fitGrid'

describe('fitGrid: a grid never has more columns than entries', () => {
  const grid = { column: 3, gutter: 16, lg: 3, md: 2, xs: 1 }

  it('one entry takes the whole row, two take two columns, three keep three', () => {
    expect(fitGrid(grid, 1)).toMatchObject({ column: 1, lg: 1, md: 1, xs: 1 })
    expect(fitGrid(grid, 2)).toMatchObject({ column: 2, lg: 2, md: 2, xs: 1 })
    expect(fitGrid(grid, 3)).toEqual(grid)
  })

  it('more entries than columns leave the grid as it is', () => {
    expect(fitGrid(grid, 40)).toEqual(grid)
  })

  it('the gutter and anything that is not a column count are untouched', () => {
    expect(fitGrid({ ...grid, gutter: [8, 24] }, 1)?.gutter).toEqual([8, 24])
  })

  it('an empty list, or no grid, has nothing to size', () => {
    expect(fitGrid(grid, 0)).toBe(grid)
    expect(fitGrid(undefined, 2)).toBeUndefined()
  })

  it('does not change the grid it is given', () => {
    const own = { column: 3 }
    fitGrid(own, 1)
    expect(own).toEqual({ column: 3 })
  })
})
