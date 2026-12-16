// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { axisWithInk, getChartCatColor, getChartCatPalette, wholeTicks, withWholeYTicks } from './chart-utils'
import { activeThemeMode } from './palette'
import type * as PaletteModule from './palette'

// The real reading, spied on: the suite below proves the chart palette asks IT for the mode.
vi.mock('./palette', async (importOriginal) => {
  const actual = await importOriginal<typeof PaletteModule>()
  return { ...actual, activeThemeMode: vi.fn(actual.activeThemeMode) }
})

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
})

describe('chart-utils — v2 categorical palette (Brand v2 §1.5)', () => {
  it('returns a 10-colour palette', () => {
    expect(getChartCatPalette()).toHaveLength(10)
  })

  it('light mode → the light palette (cat-01 = the Agentiko blue #2213CF)', () => {
    document.documentElement.setAttribute('data-theme', 'light')
    expect(getChartCatPalette()[0]).toBe('#2213CF')
  })

  it('dark mode → the dark palette (cat-01 = the Agentiko blue tint #9C8FFF)', () => {
    document.documentElement.setAttribute('data-theme', 'dark')
    expect(getChartCatPalette()[0]).toBe('#9C8FFF')
  })

  it('getChartCatColor wraps at 10 and never returns undefined', () => {
    expect(getChartCatColor(10)).toBe(getChartCatColor(0))
    expect(getChartCatColor(23)).toBeTruthy()
  })

  it('takes the mode from activeThemeMode — the one reading — not from its own look at data-theme', () => {
    document.documentElement.setAttribute('data-theme', 'light')
    vi.mocked(activeThemeMode).mockReturnValueOnce('dark')
    expect(getChartCatPalette()[0]).toBe('#9C8FFF')
  })
})

describe('chart-utils: whole-number ticks and axis labels that fit', () => {
  it('wholeTicks: whole numbers close to the data, never 0.2 and 0.4', () => {
    expect(wholeTicks(0, 1)).toEqual([0, 1])
    expect(wholeTicks(3, 9)).toEqual([4, 6, 8])
    expect(wholeTicks(0, 4)).toEqual([0, 1, 2, 3, 4])
    expect(wholeTicks(0, 0)).toEqual([0, 1])
    expect(wholeTicks(0, 37)).toEqual([0, 10, 20, 30])
    for (const max of [1, 2, 3, 7, 13, 99, 250]) { expect(wholeTicks(0, max).every(Number.isInteger)).toBe(true) }
  })

  it('withWholeYTicks: only a series of whole numbers, and never over a CR’s own scale.y', () => {
    const whole = [{ n: 1, t: 1 }, { n: 0, t: 2 }, { n: null, t: 3 }]
    expect(withWholeYTicks({}, whole, 'n').y).toMatchObject({ nice: true })
    expect(withWholeYTicks({}, [{ n: 0.5 }], 'n').y).toBeUndefined()
    expect(withWholeYTicks({ y: { tickCount: 3 } }, whole, 'n').y).toEqual({ tickCount: 3 })
    expect(withWholeYTicks({}, [], 'n').y).toBeUndefined()
  })

  it('axisWithInk: x labels stay horizontal and thin out; a y title longer than the plot is left out; the CR still wins', () => {
    const axis = axisWithInk({ y: { title: 'requests' } }, 150)
    expect(axis.x).toMatchObject({ labelAutoHide: { keepHeader: true, keepTail: true }, labelAutoRotate: false })
    expect(axis.y.title).toBe(false)
    expect(axisWithInk({ y: { title: 'requests' } }, 400).y.title).toBe('requests')
    expect(axisWithInk({ y: { title: 'requests' } }).y.title).toBe('requests')
    expect(axisWithInk({ x: { labelAutoRotate: true } }).x.labelAutoRotate).toBe(true)
    expect('title' in axisWithInk({}, 150).y).toBe(false)
  })
})
