// @vitest-environment jsdom
/**
 * Every figure of a chart is written in the viewer's language, by the one function every other widget uses (utils/numberSeparators
 * formatNumber): the value in a tooltip, the ticks of the value axis, a decimal as much as a whole number. 1.69 reads "1,69" in
 * Italian and "25.5" stays "25.5" in English. G2 draws to a canvas, so what the widget hands it is read here, as the other chart tests do.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { setLocale } from '../../i18n'
import LineChart from '../LineChart/LineChart'
import PieChart from '../PieChart/PieChart'

import BarChart from './BarChart'

const { drawn } = vi.hoisted(() => ({ drawn: { Column: [] as Record<string, unknown>[], Line: [] as Record<string, unknown>[], Pie: [] as Record<string, unknown>[] } }))
vi.mock('@ant-design/plots', () => ({
  Column: (props: Record<string, unknown>) => {
    drawn.Column.push(props)
    return null
  },
  Line: (props: Record<string, unknown>) => {
    drawn.Line.push(props)
    return null
  },
  Pie: (props: Record<string, unknown>) => {
    drawn.Pie.push(props)
    return null
  },
}))
vi.mock('../../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => ({ ref: () => undefined, width: 600 }) }))
vi.mock('../../hooks/useAutoFitChart', () => ({ useAutoFitChart: () => ({ onReady: undefined, ref: () => undefined, width: 600 }) }))

beforeEach(() => {
  drawn.Column.length = 0
  drawn.Line.length = 0
  drawn.Pie.length = 0
})
afterEach(async () => {
  cleanup()
  await setLocale('en')
})

type Format = (value: unknown) => unknown
interface Handed { axis: { y: { labelFormatter: Format } }; tooltip?: { items?: ({ channel?: string; valueFormatter?: Format } | ((row: Record<string, unknown>) => { name: string; value: unknown }))[] } }

const DATA = [{ x: 'a', y: 1.69 }, { x: 'b', y: 25500.5 }]
const bar = (extra: Record<string, unknown> = {}): Handed => {
  render(<BarChart resourcesRefs={{ items: [] }} uid='b' widget={{} as never} widgetData={{ data: DATA, xField: 'x', yField: 'y', ...extra }} />)
  return drawn.Column.at(-1) as unknown as Handed
}
const line = (extra: Record<string, unknown> = {}): Handed => {
  render(<LineChart resourcesRefs={{ items: [] }} uid='l' widget={{} as never} widgetData={{ data: DATA, xField: 'x', yField: 'y', ...extra }} />)
  return drawn.Line.at(-1) as unknown as Handed
}
const valueFormatter = (handed: Handed): Format => {
  const first = handed.tooltip?.items?.[0]
  if (!first || typeof first === 'function') { throw new Error('no valueFormatter on the tooltip') }
  expect(first.channel).toBe('y')
  return first.valueFormatter as Format
}

describe.each([['bar', bar], ['line', line]] as const)('the %s chart', (_name, draw) => {
  it('writes the tooltip value of a decimal and of a big number with the marks of the language', async () => {
    await setLocale('it')
    const format = valueFormatter(draw())
    expect([format(1.69), format(25500.5), format(4167)]).toEqual(['1,69', '25.500,5', '4.167'])
    cleanup()
    await setLocale('en')
    expect([valueFormatter(draw())(1.69), valueFormatter(draw())(25500.5)]).toEqual(['1.69', '25,500.5'])
  })

  it('writes the decimals of the value axis with the decimal mark of the language, and a CR labelFormatter still wins', async () => {
    await setLocale('it')
    expect([draw().axis.y.labelFormatter(0.5), draw().axis.y.labelFormatter(1.25)]).toEqual(['0,5', '1,25'])
    expect(draw({ axis: { y: { labelFormatter: () => 'mine' } } }).axis.y.labelFormatter(1)).toBe('mine')
  })
})

describe('LineChart valueFormat and tooltipFields', () => {
  it('the number inside the template is written in the viewer\'s language', async () => {
    await setLocale('it')
    const handed = line({ valueFormat: '{value} ms' })
    const item = (handed.tooltip?.items?.[0] as (row: Record<string, unknown>) => { value: unknown })({ x: 'a', y: 1500.5 })
    expect(item.value).toBe('1.500,5 ms')
  })

  it('a text value is put into the template as it came', async () => {
    await setLocale('it')
    const handed = line({ valueFormat: '{value} ms' })
    expect((handed.tooltip?.items?.[0] as (row: Record<string, unknown>) => { value: unknown })({ x: 'a', y: '1.5' }).value).toBe('1.5 ms')
  })
})

describe('PieChart', () => {
  it('writes the value of a slice in the tooltip with the marks of the language', async () => {
    await setLocale('it')
    render(<PieChart resourcesRefs={{ items: [] }} uid='p' widget={{} as never} widgetData={{ angleField: 'y', colorField: 'x', data: DATA }} />)
    const handed = drawn.Pie.at(-1) as unknown as Handed
    expect(valueFormatter(handed)(1.69)).toBe('1,69')
  })
})
