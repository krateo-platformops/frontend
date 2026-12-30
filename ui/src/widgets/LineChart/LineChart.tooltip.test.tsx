// @vitest-environment jsdom
/**
 * LineChart `valueFormat` and `tooltipFields`: the tooltip of a point says its y value in the format the CR gives, and
 * the extra rows it asks for, each read from the point's own row. And a `lineY` reference line keeps its value as a
 * value: under `xTimeUnit` only what stands on x becomes a moment. G2 draws to a canvas, so what the widget hands it is
 * read here; the hover itself was looked at in a browser.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { i18n, setLocale } from '../../i18n'

import type { LineChartWidgetData } from './LineChart'
import LineChart from './LineChart'

const { lineProps } = vi.hoisted(() => ({ lineProps: [] as Record<string, unknown>[] }))
vi.mock('@ant-design/plots', () => ({
  Line: (props: Record<string, unknown>) => {
    lineProps.push(props)
    return null
  },
}))
vi.mock('../../hooks/useAutoFitChart', () => ({ useAutoFitChart: () => ({ onReady: undefined, ref: () => undefined, width: 600 }) }))

type Row = Record<string, unknown>
type Item = { name: string; value: unknown } | null
interface Drawn {
  data: Row[]
  annotations?: { data?: unknown[]; type?: string }[]
  interaction?: { tooltip: { filter: (item: { value?: unknown }) => boolean } }
  tooltip?: { items?: ((row: Row) => Item)[]; title?: (row: Row) => unknown }
}
const draw = (over: Partial<LineChartWidgetData>): Drawn => {
  const widgetData = { data: [], xField: 't', yField: 'v', ...over }
  render(<LineChart resourcesRefs={{ items: [] }} uid='u' widget={{} as never} widgetData={widgetData} />)
  return lineProps.at(-1) as unknown as Drawn
}
const rows = (items: ((row: Row) => Item)[] | undefined, row: Row) => (items ?? []).map((one) => one(row))

const DATA = [{ series: 'Open', t: 'a', tip: 'between 2 s and 2.5 s', v: 2500 }, { series: 'Open', t: 'b', v: 1500 }]

beforeEach(() => { lineProps.length = 0 })
afterEach(cleanup)

describe('LineChart tooltip, without slots', () => {
  it('asks for nothing: G2\'s own tooltip, with only the y value written in the viewer\'s language (no item function, no filter)', () => {
    const drawn = draw({ data: DATA })
    expect(drawn.tooltip).toEqual({ items: [{ channel: 'y', field: 'v', valueFormatter: expect.any(Function) as unknown }] })
    expect(Object.keys(drawn.interaction?.tooltip ?? {})).not.toContain('filter')
  })

  it('valueFormat: the y value reads through the template', () => {
    const { tooltip } = draw({ colorField: 'series', data: DATA, valueFormat: '{value} ms' })
    expect(rows(tooltip?.items, DATA[0])).toEqual([{ name: 'Open', value: '2,500 ms' }])
  })

  it('tooltipFields: one row per field, from the point\'s own row, after the value', () => {
    const { tooltip } = draw({ data: DATA, tooltipFields: [{ field: 'tip', label: 'Interval' }] })
    expect(rows(tooltip?.items, DATA[0])).toEqual([{ name: 'v', value: '2,500' }, { name: 'Interval', value: 'between 2 s and 2.5 s' }])
  })

  it('a point without the field shows no such row (a null item, which the tooltip filter drops)', () => {
    const drawn = draw({ data: DATA, tooltipFields: [{ field: 'tip', label: 'Interval' }] })
    expect(rows(drawn.tooltip?.items, DATA[1])).toEqual([{ name: 'v', value: '1,500' }, null])
    expect(drawn.interaction?.tooltip.filter({ value: null })).toBe(false)
    expect(drawn.interaction?.tooltip.filter({ value: 0 })).toBe(true)
  })

  it('with several series each extra row is named after its series; a field\'s own format applies', () => {
    const { tooltip } = draw({ colorField: 'series', data: DATA, tooltipFields: [{ field: 'tip', format: '{value}!', label: 'Interval' }, { field: 'tip' }] })
    expect(rows(tooltip?.items, DATA[0])).toEqual([
      { name: 'Open', value: '2,500' },
      { name: 'Open · Interval', value: 'between 2 s and 2.5 s!' },
      { name: 'Open', value: 'between 2 s and 2.5 s' },
    ])
  })

  it('a time axis keeps its title beside the items', () => {
    const { tooltip } = draw({ data: DATA, tooltipFields: [{ field: 'tip' }], xTimeUnit: 'hour' })
    expect(typeof tooltip?.title).toBe('function')
    expect(tooltip?.items).toHaveLength(2)
  })
})

describe('LineChart tooltip, with slots', () => {
  const SLOTS = [
    { series: 'Open', slot: 'partial', t: 3600, tip: 'so far text', v: 1200 },
    { series: 'Open', slot: 'missing', t: 1800, tip: 'must not show', v: null },
    { series: 'Open', t: 0, tip: 'whole slot text', v: 2500 },
  ]
  it('a whole slot: the formatted value and the extra row', () => {
    const { tooltip } = draw({ colorField: 'series', data: SLOTS, slotField: 'slot', tooltipFields: [{ field: 'tip', label: 'Interval' }], valueFormat: '{value} ms', xTimeUnit: 'hour' })
    expect(rows(tooltip?.items, SLOTS[2])).toEqual([{ name: 'Open', value: '2,500 ms' }, { name: 'Open · Interval', value: 'whole slot text' }])
  })
  it('a slot with no data has no row at all, extras included: its tooltip is the band\'s', () => {
    const { tooltip } = draw({ colorField: 'series', data: SLOTS, slotField: 'slot', tooltipFields: [{ field: 'tip', label: 'Interval' }], valueFormat: '{value} ms', xTimeUnit: 'hour' })
    expect(rows(tooltip?.items, SLOTS[1])).toEqual([null, null])
  })
  it('the slot still filling: its value so far, formatted, then "so far"; its extra row', () => {
    const drawn = draw({ colorField: 'series', data: SLOTS, slotField: 'slot', tooltipFields: [{ field: 'tip' }], valueFormat: '{value} ms', xTimeUnit: 'hour' })
    // The row G2 hands the tooltip is the drawn one (its x a moment), not the one the CR sent.
    const [value, extra] = rows(drawn.tooltip?.items, drawn.data.find((row) => row.slot === 'partial')!) as { name: string; value: string }[]
    expect(value.value).toMatch(/^1,200 ms/)
    expect(value.value).toMatch(/so far/i)
    expect(extra).toEqual({ name: 'Open', value: 'so far text' })
  })
  it('without the new keys the slot tooltip is what it was: one item, the bare value (written with the thousands mark of the language)', () => {
    const { tooltip } = draw({ colorField: 'series', data: SLOTS, slotField: 'slot', xTimeUnit: 'hour' })
    expect(rows(tooltip?.items, SLOTS[2])).toEqual([{ name: 'Open', value: '2,500' }])
  })
})

describe('LineChart annotations on a time axis', () => {
  const at = (hour: number) => new Date(2026, 10, 25, hour).getTime() / 1000
  const marks = (annotations: unknown[]) => draw({ annotations: annotations as never, data: [{ t: at(8), v: 3 }, { t: at(9), v: 4 }], xTimeUnit: 'hour' }).annotations ?? []

  it('a bare number in a lineY is a value, never a moment (it made the y axis a time axis and drew no line)', () => {
    expect(marks([{ data: [2000], type: 'lineY' }])[0].data).toEqual([2000])
  })
  it('the same for a rangeY', () => {
    expect(marks([{ data: [2000], type: 'rangeY' }])[0].data).toEqual([2000])
  })
  it('a bare number in a lineX is still a moment', () => {
    expect(marks([{ data: [at(9)], type: 'lineX' }])[0].data).toEqual([new Date(at(9) * 1000)])
  })
  it('an object carries its x field, and only that is a moment, on either mark', () => {
    const [line] = marks([{ data: [{ t: at(8), v: 2000 }], type: 'lineY' }])
    expect(line.data).toEqual([{ t: new Date(at(8) * 1000), v: 2000 }])
  })

  describe('tooltipFields: a row\'s value by the message key and parameters of the point\'s own row', () => {
    const BUNDLE = 'translation'
    const KEYED = [
      { calls: 206749, t: 'a', tip: 'between 1.0 s and 1.5 s', tipKey: 'test.tip.between', tipParams: { hi: 1500, lo: 1000 }, v: 1500 },
      { t: 'b', tip: 'plain only', v: 900 },
      { t: 'c', tip: 'unknown key', tipKey: 'test.tip.nothing-here', v: 800 },
      { t: 'd', tip: 'as json', tipKey: 'test.tip.calls', tipParams: '{"count": 3412}', v: 700 },
    ]
    const field = { field: 'tip', label: 'Interval', valueKeyField: 'tipKey', valueParamsField: 'tipParams' }
    beforeEach(() => {
      i18n.addResources('en', BUNDLE, { 'test.tip.between': 'between {lo, number, grouped} ms and {hi, number, grouped} ms', 'test.tip.calls': '{count, plural, one {{count, number, grouped} call} other {{count, number, grouped} calls}}' })
      i18n.addResources('it', BUNDLE, { 'test.tip.between': 'tra {lo, number, grouped} ms e {hi, number, grouped} ms', 'test.tip.calls': '{count, plural, one {{count, number, grouped} chiamata} other {{count, number, grouped} chiamate}}' })
    })
    afterEach(async () => {
      i18n.removeResourceBundle('en', BUNDLE)
      i18n.removeResourceBundle('it', BUNDLE)
      await setLocale('en')
    })

    it('in English: the message written with the point\'s parameters', async () => {
      await setLocale('en')
      const { tooltip } = draw({ data: KEYED, tooltipFields: [field] })
      expect(rows(tooltip?.items, KEYED[0])[1]).toEqual({ name: 'Interval', value: 'between 1,000 ms and 1,500 ms' })
    })

    it('in Italian: the same point, in the viewer\'s language, the parameters as a JSON text too', async () => {
      await setLocale('it')
      const { tooltip } = draw({ data: KEYED, tooltipFields: [field] })
      expect(rows(tooltip?.items, KEYED[0])[1]).toEqual({ name: 'Interval', value: 'tra 1.000 ms e 1.500 ms' })
      expect(rows(tooltip?.items, KEYED[3])[1]).toEqual({ name: 'Interval', value: '3.412 chiamate' })
    })

    it('a point with no key, or a key the catalog does not know, shows today\'s plain value', async () => {
      await setLocale('it')
      const { tooltip } = draw({ data: KEYED, tooltipFields: [field] })
      expect(rows(tooltip?.items, KEYED[1])[1]).toEqual({ name: 'Interval', value: 'plain only' })
      expect(rows(tooltip?.items, KEYED[2])[1]).toEqual({ name: 'Interval', value: 'unknown key' })
    })

    it('a field that names no key field behaves exactly as before', async () => {
      await setLocale('it')
      const { tooltip } = draw({ data: KEYED, tooltipFields: [{ field: 'tip', label: 'Interval' }] })
      expect(rows(tooltip?.items, KEYED[0])[1]).toEqual({ name: 'Interval', value: 'between 1.0 s and 1.5 s' })
    })

    it('with slots (the path the SLO charts take) the keyed row is the same', async () => {
      await setLocale('it')
      const data = KEYED.map((row) => ({ ...row, series: 'Open', slot: 'ok' }))
      const drawn = draw({ colorField: 'series', data, slotField: 'slot', tooltipFields: [field] })
      const all = (drawn.tooltip?.items ?? []).map((one) => one(data[0])).filter(Boolean)
      expect(all.map((i) => (i as { value: unknown }).value)).toContain('tra 1.000 ms e 1.500 ms')
    })
  })
})
