// @vitest-environment jsdom
/**
 * #1524: in a PieChart, and in a BarChart or LineChart with `stack: true`, the tooltip of a part read the `y` channel, which
 * in a stacked chart holds the running total of the part and every part below it (Ready 4 over Updating 1 over Failed 2 read
 * 7, 3 and 2). The item now names the row's own field, which G2 reads before the channel (its `extractTooltip`: `field ?
 * data[i][field] : encode[channel].value[i]`). G2 draws to a canvas, so what each chart hands it is read here.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

import BarChart from '../widgets/BarChart/BarChart'
import LineChart from '../widgets/LineChart/LineChart'
import PieChart from '../widgets/PieChart/PieChart'

import { yValueTooltip } from './chart-utils'

const { keep, props } = vi.hoisted(() => {
  const drawnBy: Record<string, Record<string, unknown>[]> = {}
  return {
    keep: (name: string) => (drawn: Record<string, unknown>) => {
      drawnBy[name] = [...(drawnBy[name] ?? []), drawn]
      return null
    },
    props: drawnBy,
  }
})
vi.mock('@ant-design/plots', () => ({ Bar: keep('Bar'), Column: keep('Column'), Line: keep('Line'), Pie: keep('Pie') }))
vi.mock('../hooks/useAutoFitChart', () => ({ useAutoFitChart: () => ({ onReady: undefined, ref: () => undefined, width: 600 }) }))
vi.mock('../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => ({ ref: () => undefined, width: 600 }) }))

afterEach(cleanup)

type Item = { channel?: string; field?: string }
const itemsOf = (drawn: Record<string, unknown> | undefined): Item[] => ((drawn?.tooltip as { items?: Item[] } | undefined)?.items ?? [])
/** What G2 writes for a tooltip item of a row, given what its y channel holds there. */
const g2Value = (item: Item, row: Record<string, unknown>, yChannel: number): unknown => (item.field ? row[item.field] : yChannel)

const ROWS = [{ databases: 4, state: 'Ready' }, { databases: 1, state: 'Updating' }, { databases: 2, state: 'Failed' }]
const STACKED_Y = [7, 3, 2]

describe('a stacked part\'s tooltip says the part\'s own value (#1524)', () => {
  it('yValueTooltip names the field, so G2 reads the row and not the running total', () => {
    const item = yValueTooltip('en', 'databases')
    expect(ROWS.map((row, index) => g2Value(item, row, STACKED_Y[index]))).toEqual([4, 1, 2])
  })

  it('PieChart reads its angleField', () => {
    render(<PieChart resourcesRefs={{ items: [] }} uid='p' widget={{} as never} widgetData={{ angleField: 'databases', colorField: 'state', data: ROWS }} />)
    expect(itemsOf(props.Pie?.at(-1))).toMatchObject([{ channel: 'y', field: 'databases' }])
  })

  it('a stacked BarChart reads its yField', () => {
    render(<BarChart resourcesRefs={{ items: [] }} uid='b' widget={{} as never} widgetData={{ colorField: 'env', data: [{ env: 'production', services: 3, team: 'payments' }], stack: true, xField: 'team', yField: 'services' }} />)
    const drawn = [...(props.Bar ?? []), ...(props.Column ?? [])].at(-1)
    expect(itemsOf(drawn)).toMatchObject([{ channel: 'y', field: 'services' }])
  })

  it('a stacked LineChart reads its yField', () => {
    render(<LineChart resourcesRefs={{ items: [] }} uid='l' widget={{} as never} widgetData={{ colorField: 'env', data: [{ env: 'production', services: 3, team: 'payments' }], stack: true, xField: 'team', yField: 'services' }} />)
    expect(itemsOf(props.Line?.at(-1))).toMatchObject([{ channel: 'y', field: 'services' }])
  })
})
