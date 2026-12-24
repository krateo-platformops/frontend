// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'

import { formatCount } from '../utils/numberSeparators'

import { axisWithInk, getChartCatColor, getChartCatPalette, wholeTicks, withWholeYTicks, everyNthLabel, labelStep, LEGEND_ROW, legendGrowth, legendRows } from './chart-utils'
import { contrastRatio } from './contrast'
import { activeThemeMode, getColorCode } from './palette'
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

describe('labelStep, everyNthLabel: x labels under bars keep a readable gap', () => {
  const days = ['10 Dec', '11 Dec', '12 Dec', '13 Dec', '14 Dec', '15 Dec', '16 Dec']

  it('every label when they fit, every other one when they would stand closer than the gap, the same in both languages', () => {
    expect(labelStep(days, 700)).toBe(1)
    expect(labelStep(days, 358)).toBe(2)
    expect(labelStep(['10 dic', '11 dic', '12 dic', '13 dic', '14 dic', '15 dic', '16 dic'], 358)).toBe(2)
    expect(labelStep(days, 200)).toBeGreaterThan(2)
  })

  it('an unmeasured or empty chart keeps them all', () => {
    expect(labelStep(days, 0)).toBe(1)
    expect(labelStep(['a'], 100)).toBe(1)
  })

  it('keeps the last label and every step-th one back from it; no filter when all are kept', () => {
    const keep = everyNthLabel(7, 2)!
    expect(days.filter((_, index) => keep(undefined, index))).toEqual(['10 Dec', '12 Dec', '14 Dec', '16 Dec'])
    expect(everyNthLabel(7, 1)).toBeUndefined()
  })
})

describe('chart-utils: the rows a legend takes', () => {
  // 100 px an entry, 17 px of marker and space of it: the text is 83 wide. The legend wraps in the width less 32.
  const widthOf = () => 83
  const names = (count: number) => Array.from({ length: count }, (_, index) => `name ${index}`)

  it('has no rows without entries', () => {
    expect(legendRows([], 400, widthOf)).toBe(0)
    expect(legendGrowth([], 400, widthOf)).toBe(0)
  })

  it('puts entries on a row while they fit, 12 px apart, and starts a new row when the next does not', () => {
    // 368 of room: three entries take 100 + 12 + 100 + 12 + 100 = 324, four take 436.
    expect(legendRows(names(3), 400, widthOf)).toBe(1)
    expect(legendRows(names(4), 400, widthOf)).toBe(2)
    expect(legendRows(names(9), 400, widthOf)).toBe(3)
    // 100 + 12 + 100 = 212 fits 212 of room exactly, a pixel less does not
    expect(legendRows(names(2), 244, widthOf)).toBe(1)
    expect(legendRows(names(2), 243, widthOf)).toBe(2)
  })

  it('gives one row to an entry wider than the room, alone on its row', () => {
    expect(legendRows(names(2), 100, () => 300)).toBe(2)
    expect(legendRows(names(1), 20, () => 300)).toBe(1)
  })

  it('grows the box by the rows beyond the first, none for one row', () => {
    expect(legendGrowth(names(3), 400, widthOf)).toBe(0)
    expect(legendGrowth(names(4), 400, widthOf)).toBe(LEGEND_ROW)
    expect(legendGrowth(names(9), 400, widthOf)).toBe(2 * LEGEND_ROW)
  })

  it('counts a name once, as the legend lists it once', () => {
    expect(legendGrowth(['a', 'a', 'a', 'a', 'a', 'a'], 400, widthOf)).toBe(0)
  })
})

describe('chart-utils: the axis figures', () => {
  it('draws the labels and the title in the secondary text colour at full strength, in both modes', () => {
    for (const [mode, card] of [['light', '#FFFFFF'], ['dark', '#120E1A']] as const) {
      document.documentElement.setAttribute('data-theme', mode)
      const { x, y } = axisWithInk(undefined, 300, 'en')
      for (const axis of [x, y]) {
        expect(axis).toMatchObject({ labelFill: getColorCode('gray'), labelOpacity: 1, titleOpacity: 1 })
      }
      // G2's own 45% left the labels at 2:1; at full strength the colour has the contrast text needs.
      expect(contrastRatio(String(x.labelFill), card)).toBeGreaterThanOrEqual(4.5)
    }
  })

  it('leaves an opacity the CR sets as it is', () => {
    expect(axisWithInk({ y: { labelOpacity: 0.5 } }).y.labelOpacity).toBe(0.5)
  })
})

describe('chart-utils: the axis ticks in the language of the viewer', () => {
  it('writes the ticks in the language of the viewer: whole and decimal, small steps with their digits, the CR formatter first', () => {
    const tick = (locale: string, value: number) => (axisWithInk(undefined, 300, locale).y.labelFormatter as (v: unknown) => unknown)(value)
    expect([0, 1, 1500].map((value) => tick('it', value))).toEqual(['0', '1', '1.500'])
    expect([0.5, 1.5, 0.001, 0.0005].map((value) => tick('it', value))).toEqual(['0,5', '1,5', '0,001', '0,0005'])
    expect([0.5, 1.5, 0.001, 1500].map((value) => tick('en', value))).toEqual(['0.5', '1.5', '0.001', '1,500'])
    const mine = () => 'mine'
    expect(axisWithInk({ y: { labelFormatter: mine } }, 300, 'it').y.labelFormatter).toBe(mine)
  })

  it('writes the ticks 0, 0.5, 1, 1.5, 2 of a spend axis as the language does, and a decimal with thousands too', () => {
    const ticks = (locale: string) => [0, 0.5, 1, 1.5, 2].map((value) => (axisWithInk(undefined, 300, locale).y.labelFormatter as (v: unknown) => unknown)(value))
    expect(ticks('it')).toEqual(['0', '0,5', '1', '1,5', '2'])
    // English is the control: the point stays a point.
    expect(ticks('en')).toEqual(['0', '0.5', '1', '1.5', '2'])
    const tick = (locale: string, value: number) => (axisWithInk(undefined, 300, locale).y.labelFormatter as (v: unknown) => unknown)(value)
    expect([tick('it', 1500.5), tick('it', 25500.25)]).toEqual(['1.500,5', '25.500,25'])
    expect([tick('en', 1500.5), tick('en', 25500.25)]).toEqual(['1,500.5', '25,500.25'])
  })

  it('control: a formatter that only groups whole numbers leaves a decimal tick as it came', () => {
    expect([formatCount(0.5, 'it'), formatCount(1500, 'it')]).toEqual([0.5, '1.500'])
  })
})
