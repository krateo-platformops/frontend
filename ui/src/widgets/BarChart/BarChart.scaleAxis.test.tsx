// @vitest-environment jsdom
/**
 * BarChart `colorMap`, `scale` and `axis`, exactly as LineChart has them (approved charts mockup, 2026-11-25; audit
 * CHART-3 and CHART-4): incident counts need series colours by name (Opened red, Resolved grey), whole-number ticks
 * and a unit on the y axis. One mapping for both charts (theme/chart-utils), so the same CR fields give the same G2
 * config; this reads back what BarChart hands G2, side by side with LineChart.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import { CHART_MARGIN, getChartCatPalette } from '../../theme/chart-utils'
import { getColorCode } from '../../theme/palette'
import LineChart from '../LineChart/LineChart'

import BarChart from './BarChart'

const { drawn } = vi.hoisted(() => ({ drawn: { Column: [] as Record<string, unknown>[], Line: [] as Record<string, unknown>[] } }))
vi.mock('@ant-design/plots', () => ({
  Column: (props: Record<string, unknown>) => {
    drawn.Column.push(props)
    return null
  },
  Line: (props: Record<string, unknown>) => {
    drawn.Line.push(props)
    return null
  },
}))
vi.mock('../../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => ({ ref: () => undefined, width: 600 }) }))
vi.mock('../../hooks/useAutoFitChart', () => ({ useAutoFitChart: () => ({ onReady: undefined, ref: () => undefined, width: 600 }) }))

afterEach(() => {
  cleanup()
  drawn.Column.length = 0
  drawn.Line.length = 0
})

type Fields = { axis?: Record<string, unknown>; colorMap?: Record<string, string>; data?: typeof DATA; scale?: Record<string, unknown>; xTimeUnit?: 'day' | 'hour' }
interface Handed { axis: { x: Record<string, unknown>; y: Record<string, unknown> }; scale: { color: { domain?: string[]; range: string[] }; y?: Record<string, unknown> } }

const DATA = [{ s: 'Opened', x: 'Mon', y: 2 }, { s: 'Resolved', x: 'Mon', y: 1 }]
const bar = (fields: Fields): Handed => {
  render(<BarChart resourcesRefs={{ items: [] }} uid='b' widget={{} as never} widgetData={{ colorField: 's', data: DATA, xField: 'x', yField: 'y', ...fields }} />)
  return drawn.Column.at(-1) as unknown as Handed
}
const line = (fields: Fields): Handed => {
  render(<LineChart resourcesRefs={{ items: [] }} uid='l' widget={{} as never} widgetData={{ colorField: 's', data: DATA, xField: 'x', yField: 'y', ...fields }} />)
  return drawn.Line.at(-1) as unknown as Handed
}

describe('BarChart colorMap, scale, axis', () => {
  it('colorMap: each series its palette colour, read for the mode, as a G2 color domain and range', () => {
    const { scale } = bar({ colorMap: { Opened: 'red', Resolved: 'gray' } })
    expect(scale.color).toEqual({ domain: ['Opened', 'Resolved'], range: [getColorCode('red'), getColorCode('gray')] })
  })

  it('scale: the CR’s own channels pass to G2, beside the series colours', () => {
    const { scale } = bar({ colorMap: { Opened: 'red' }, scale: { y: { domainMax: 4, tickCount: 5 } } })
    expect(scale.y).toEqual({ domainMax: 4, tickCount: 5 })
    // 'Resolved' is in the data and the map does not name it: it has a palette colour that is not red; the order is the data's.
    expect(scale.color.domain).toEqual(['Opened', 'Resolved'])
    expect(scale.color.range).toEqual([getColorCode('red'), expect.not.stringMatching(new RegExp(getColorCode('red'), 'i'))])
  })

  it('without colorMap the series take the chart palette, and a CR’s scale.color still wins', () => {
    expect(bar({}).scale.color).toEqual({ range: getChartCatPalette() })
    cleanup()
    expect(bar({ scale: { color: { range: ['#000000'] } } }).scale.color).toEqual({ range: ['#000000'] })
  })

  it('axis: the CR’s keys reach G2 over the theme ink; an axis it did not set keeps the ink', () => {
    const { axis } = bar({ axis: { y: { labelFill: '#ff0000', tickCount: 5, title: 'incidents' } } })
    expect(axis.y).toMatchObject({ labelFill: '#ff0000', tickCount: 5, title: 'incidents', titleFill: getColorCode('gray') })
    expect(axis.x).toMatchObject({ labelAutoRotate: false, labelFill: getColorCode('gray'), titleFill: getColorCode('gray') })
  })

  it('a CR’s own axis.x.labelFormatter wins over the time labels, as on LineChart', () => {
    const mine = () => 'mine'
    const { axis } = bar({ axis: { x: { labelFormatter: mine } }, xTimeUnit: 'day' })
    expect(axis.x.labelFormatter).toBe(mine)
  })

  it('the same fields give LineChart and BarChart the same scale and axis', () => {
    const fields = { axis: { x: { tickCount: 6 }, y: { title: 'incidents' } }, colorMap: { Opened: 'red', Resolved: 'gray' }, scale: { y: { domainMax: 4, tickCount: 5 } } }
    const fromBar = bar(fields)
    const fromLine = line(fields)
    expect(fromBar.scale).toEqual(fromLine.scale)
    expect(fromBar.axis).toEqual(fromLine.axis)
  })

  it('the y ticks of a count carry the thousands mark of the language, on both charts; a CR labelFormatter still wins', async () => {
    await setLocale('it')
    const format = (handed: Handed) => (handed.axis.y.labelFormatter as (value: unknown) => unknown)
    expect([format(bar({}))(11300), format(bar({}))(4167), format(bar({}))('11300'), format(bar({}))(1.5)]).toEqual(['11.300', '4.167', '11300', '1,5'])
    expect(format(line({}))(11300)).toBe('11.300')
    expect(bar({ axis: { y: { labelFormatter: () => 'mine' } } }).axis.y.labelFormatter).not.toBe(format(bar({})))
    expect((bar({ axis: { y: { labelFormatter: () => 'mine' } } }).axis.y.labelFormatter as () => string)()).toBe('mine')
    await setLocale('en')
  })

  it('series the colorMap does not name take palette colours no named series has, on both charts', () => {
    const three = [...DATA, { s: 'Other', x: 'Mon', y: 3 }, { s: 'Later', x: 'Mon', y: 1 }]
    const palette = getChartCatPalette()
    // 'blue' is named and coincides with the palette's first colour: the unnamed ones must not take it.
    const named = getColorCode('blue')
    for (const handed of [bar({ colorMap: { Opened: 'blue' }, data: three }), line({ colorMap: { Opened: 'blue' }, data: three })]) {
      const { domain, range } = handed.scale.color
      expect(domain).toEqual(['Opened', 'Resolved', 'Other', 'Later'])
      expect(range[0]).toBe(named)
      expect(range.slice(1).includes(named)).toBe(false)
      expect(new Set(range).size).toBe(range.length)
      expect(range.slice(1).every((colour) => palette.includes(colour))).toBe(true)
    }
  })

  it('control: a colorMap that names every series draws them as named, and no colorMap keeps the palette', () => {
    expect(bar({ colorMap: { Opened: 'red', Resolved: 'gray' } }).scale.color).toEqual({ domain: ['Opened', 'Resolved'], range: [getColorCode('red'), getColorCode('gray')] })
    expect(bar({}).scale.color.range).toEqual(getChartCatPalette())
  })

  it('colorMap decides a colour, never a position: "others" first, in the middle or last in the data keeps its place in the legend order', () => {
    const rest = ['a', 'b', 'c', 'd', 'e']
    for (const order of [['others', ...rest], ['a', 'b', 'others', 'c', 'd', 'e'], [...rest, 'others']]) {
      const rows = order.map((name) => ({ s: name, x: 'Mon', y: 1 }))
      for (const handed of [bar({ colorMap: { others: 'gray' }, data: rows }), line({ colorMap: { others: 'gray' }, data: rows })]) {
        const { domain, range } = handed.scale.color
        expect(domain).toEqual(order)
        // six different colours; the named one is its own, in its own place
        expect(new Set(range).size).toBe(6)
        expect(range[order.indexOf('others')]).toBe(getColorCode('gray'))
      }
    }
  })

  it('without a colorMap the CR’s own scale.color still wins over the palette', () => {
    expect(bar({ scale: { color: { range: ['#111111', '#222222'] } } }).scale.color).toEqual({ range: ['#111111', '#222222'] })
  })

  it('the legend of a bar or line chart is held to the chart’s width and may have as many rows as it needs, with no pager', () => {
    const legendOf = (handed: unknown) => (handed as { legend: { color: { length?: number; maxRows: number } } }).legend.color
    // The room is the chart's width less its margin on both sides (the legend starts at the left margin); the margins are set on the chart.
    expect([legendOf(bar({})).length, legendOf(line({})).length]).toEqual([600 - 2 * CHART_MARGIN, 600 - 2 * CHART_MARGIN])
    const marginsOf = (handed: unknown) => [(handed as { marginLeft?: number }).marginLeft, (handed as { marginRight?: number }).marginRight]
    expect([marginsOf(bar({})), marginsOf(line({}))]).toEqual([[CHART_MARGIN, CHART_MARGIN], [CHART_MARGIN, CHART_MARGIN]])
    expect(legendOf(bar({})).maxRows).toBeGreaterThan(3)
    expect(legendOf(line({})).maxRows).toBeGreaterThan(3)
  })
})
