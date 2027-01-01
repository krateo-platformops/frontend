// @vitest-environment jsdom
/**
 * The CR's words for a chart's categories (utils/chartLabels), through the three chart widgets. G2 draws to a canvas,
 * so what each widget hands it is read back: the legend formatter, the tooltip names and title, the axis tick, and the
 * slot marks. A chart that sends no words is handed what it always was.
 */
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { props } = vi.hoisted(() => ({ props: { Column: [] as Record<string, unknown>[], Line: [] as Record<string, unknown>[], Pie: [] as Record<string, unknown>[] } }))
vi.mock('@ant-design/plots', () => ({
  Column: (drawn: Record<string, unknown>) => { props.Column.push(drawn); return null },
  Line: (drawn: Record<string, unknown>) => { props.Line.push(drawn); return null },
  Pie: (drawn: Record<string, unknown>) => { props.Pie.push(drawn); return null },
}))
vi.mock('../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => ({ ref: () => undefined, width: 600 }) }))

import BarChart from '../widgets/BarChart/BarChart'
import LineChart from '../widgets/LineChart/LineChart'
import PieChart from '../widgets/PieChart/PieChart'

import { chartWords, seriesWord, xWord } from './chartLabels'

// The texts below hold a date without its year, which is how a date of the current year is written: the clock stands in that year.
beforeEach(() => { vi.useFakeTimers({ now: Date.parse('2026-12-28T12:00:00Z'), toFake: ['Date'] }) })
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  props.Column.length = 0
  props.Line.length = 0
  props.Pie.length = 0
})

type Row = Record<string, unknown>
const words = {
  legendLabels: [{ label: 'In salute', value: 'Healthy' }],
  partialLabel: 'finora',
  xLabels: [{ label: 'Lun', value: 'Mon' }],
}
const data = [{ k: 'Healthy', v: 3, x: 'Mon' }, { k: 'Failed', v: 1, x: 'Tue' }]
const legendOf = (chart: Record<string, unknown>) => (chart.legend as { color: { labelFormatter?: (c: unknown) => string } }).color
const tooltipOf = (chart: Record<string, unknown>) => chart.tooltip as { items?: ((row: Row, i?: number, d?: unknown, c?: unknown) => { color?: string; name: string; value: unknown })[]; title?: (row: Row) => unknown }
const axisX = (chart: Record<string, unknown>) => (chart.axis as { x: { labelFormatter: (v: unknown) => unknown } }).x.labelFormatter

describe('chartWords', () => {
  it('is undefined when nothing is worded, and reads series and x with the data as the fallback', () => {
    expect(chartWords({})).toBeUndefined()
    const named = chartWords(words)
    expect(seriesWord(named, 'Healthy')).toBe('In salute')
    expect(seriesWord(named, 'Failed')).toBe('Failed')
    expect(xWord(named, 'Mon')).toBe('Lun')
    expect(xWord(named, 'Tue')).toBeUndefined()
  })
})

describe('BarChart words', () => {
  const draw = (extra: object = {}) => {
    render(<BarChart resourcesRefs={{ items: [] }} uid='b' widget={{} as never} widgetData={{ colorField: 'k', data, xField: 'x', yField: 'v', ...extra }} />)
    return props.Column.at(-1)!
  }

  it('words the legend, the axis ticks and the tooltip (series name and title)', () => {
    const drawn = draw(words)
    expect(legendOf(drawn).labelFormatter?.('Healthy')).toBe('In salute')
    expect(axisX(drawn)('Mon')).toBe('Lun')
    expect(axisX(drawn)('Tue')).toBe('Tue')
    expect(tooltipOf(drawn).items![0]({ k: 'Healthy', v: 3, x: 'Mon' }).name).toBe('In salute')
    expect(tooltipOf(drawn).title!({ x: 'Mon' })).toBe('Lun')
  })

  it('words the "so far" mark over the slot and after its value', () => {
    const drawn = draw({ ...words, data: [{ k: 'Healthy', slot: 'partial', v: 3, x: 'Mon' }], slotField: 'slot' })
    const text = (drawn.annotations as { style: { text?: string } }[]).find((mark) => mark.style.text)?.style.text
    expect(text).toBe('finora')
    expect(tooltipOf(drawn).items![0]({ k: 'Healthy', slot: 'partial', v: 3, x: 'Mon' }).value).toBe('3 · finora')
  })

  it('without words the chart is handed what it was: no label formatter, and a tooltip of nothing but G2\'s own rows with the y value written in the viewer\'s language (no title, no item function)', () => {
    const drawn = draw()
    expect(legendOf(drawn)).not.toHaveProperty('labelFormatter')
    expect(drawn.tooltip).toEqual({ items: [{ channel: 'y', field: 'v', valueFormatter: expect.any(Function) as unknown }] })
  })
})

describe('the default "so far" is the viewer language', () => {
  it('reads "finora" in Italian when the CR names no partialLabel, over the slot, and in the value, with no legend entry of its own', async () => {
    const { setLocale } = await import('../i18n')
    await setLocale('it')
    render(<BarChart resourcesRefs={{ items: [] }} uid='b' widget={{} as never} widgetData={{ data: [{ slot: 'partial', v: 3, x: 'Mon' }], slotField: 'slot', xField: 'x', yField: 'v' }} />)
    const drawn = props.Column.at(-1)!
    expect((drawn.annotations as { style: { text?: string } }[]).find((mark) => mark.style.text)?.style.text).toBe('finora')
    expect(tooltipOf(drawn).items![0]({ slot: 'partial', v: 3, x: 'Mon' }).value).toBe('3 · finora')
    // The bar is labelled itself, so the legend under the chart has no entry for it.
    expect(screen.queryByText('finora')).toBeNull()
    await setLocale('en')
  })
})

describe('the default "No data" is the viewer language', () => {
  it('reads Italian over the band and in the tooltip title, ranges included', async () => {
    const { setLocale } = await import('../i18n')
    await setLocale('it')
    const rows = [{ k: 'a', slot: 'whole', v: 1, x: 'Mon' }, { k: 'a', slot: 'missing', v: null, x: 'Tue' }, { k: 'a', slot: 'missing', v: null, x: 'Wed' }, { k: 'a', slot: 'whole', v: 1, x: 'Thu' }]
    render(<LineChart resourcesRefs={{ items: [] }} uid='l' widget={{} as never} widgetData={{ colorField: 'k', data: rows, slotField: 'slot', xField: 'x', yField: 'v' }} />)
    const drawn = props.Line.at(-1)!
    // The band carries no word in the plot: "Nessun dato" is the legend's and the tooltip title's.
    expect((drawn.annotations as { labels?: unknown[] }[]).flatMap((mark) => mark.labels ?? [])).toEqual([])
    // Tue and Wed are literal x values here (no time axis): shown as the data names them.
    expect(tooltipOf(drawn).title!({ x: 'Tue' })).toBe('Nessun dato · da Tue a Wed')
    cleanup()
    // On a time axis the chart formats the times itself, in the viewer's language.
    const day = (date: number) => Date.UTC(2026, 10, date, 12) / 1000
    const timed = [{ k: 'a', slot: 'whole', v: 1, x: day(23) }, { k: 'a', slot: 'missing', v: null, x: day(24) }, { k: 'a', slot: 'missing', v: null, x: day(25) }, { k: 'a', slot: 'whole', v: 1, x: day(26) }]
    render(<BarChart resourcesRefs={{ items: [] }} uid='b' widget={{} as never} widgetData={{ colorField: 'k', data: timed, slotField: 'slot', xField: 'x', xTimeUnit: 'day', yField: 'v' } as never} />)
    const title = String(tooltipOf(props.Column.at(-1)!).title!({ x: day(24) }))
    expect(title).toMatch(/^Nessun dato · da 24 nov a 25 nov$/)
    await setLocale('en')
  })
})

describe('LineChart words', () => {
  const draw = (extra: object = {}) => {
    render(<LineChart resourcesRefs={{ items: [] }} uid='l' widget={{} as never} widgetData={{ colorField: 'k', data, xField: 'x', yField: 'v', ...extra }} />)
    return props.Line.at(-1)!
  }

  it('words the legend, the axis ticks and the tooltip', () => {
    const drawn = draw(words)
    expect(legendOf(drawn).labelFormatter?.('Healthy')).toBe('In salute')
    expect(axisX(drawn)('Mon')).toBe('Lun')
    expect(tooltipOf(drawn).items![0]({ k: 'Healthy', v: 3, x: 'Mon' }).name).toBe('In salute')
    expect(tooltipOf(drawn).title!({ x: 'Mon' })).toBe('Lun')
  })

  it('writes neither the "so far" mark nor the "No data" band in the plot (the legend words them)', () => {
    const drawn = draw({ data: [{ k: 'Healthy', slot: 'partial', v: 3, x: 'Mon' }, { k: 'Healthy', slot: 'missing', v: null, x: 'Tue' }], missingLabel: 'nessun dato', partialLabel: 'finora', slotField: 'slot' })
    const texts = (drawn.annotations as { labels?: { text: () => string }[]; style?: { text?: string } }[]).flatMap((mark) => [mark.style?.text, ...(mark.labels?.map((label) => label.text()) ?? [])])
    expect(texts.filter(Boolean)).toEqual([])
  })

  it('without words there is no formatter', () => {
    expect(legendOf(draw())).not.toHaveProperty('labelFormatter')
  })
})

describe('PieChart words', () => {
  it('names the slice in the tooltip as the legend does, with the slice colour', () => {
    render(<PieChart resourcesRefs={{ items: [] }} uid='p' widget={{} as never} widgetData={{ angleField: 'v', colorField: 'k', data, legendLabels: words.legendLabels }} />)
    const drawn = props.Pie.at(-1)!
    const item = tooltipOf(drawn).items![0]({ k: 'Healthy', v: 3 })
    // The colour is the slice's own, from the same scale the chart is given.
    const scale = (drawn.scale as { color: { range: string[] } }).color
    expect(item).toEqual({ color: scale.range[0], name: 'In salute', value: '3' })
    expect(tooltipOf(drawn).items![0]({ k: 'Failed', v: 1 }).color).toBe(scale.range[1])
    expect(screen.queryByText('x')).toBeNull()
  })

  it('without legendLabels the tooltip is G2\'s own, with only the value written in the viewer\'s language', () => {
    render(<PieChart resourcesRefs={{ items: [] }} uid='p' widget={{} as never} widgetData={{ angleField: 'v', colorField: 'k', data }} />)
    expect(props.Pie.at(-1)).toHaveProperty('tooltip', { items: [{ channel: 'y', field: 'v', valueFormatter: expect.any(Function) as unknown }] })
  })
})
