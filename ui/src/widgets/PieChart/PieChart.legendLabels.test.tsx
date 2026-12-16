// @vitest-environment jsdom
/**
 * PieChart `legendLabels`: the legend words each category in the viewer's language. The chart is
 * drawn to canvas, so the Pie is a prop-recorder; what is read back is the formatter G2 is handed.
 */
import { cleanup, render } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

import { i18n, resolveMessageKeys, setLocale } from '../../i18n'

const { pieProps } = vi.hoisted(() => ({ pieProps: [] as Record<string, unknown>[] }))
vi.mock('@ant-design/plots', () => ({
  Pie: (props: Record<string, unknown>) => {
    pieProps.push(props)
    return null
  },
}))
vi.mock('../../hooks/useMeasuredWidth', () => ({ useMeasuredWidth: () => ({ ref: () => undefined, width: 600 }) }))

import PieChart from './PieChart'
import type { PieChartWidgetData } from './PieChart'

beforeAll(() => {
  i18n.addResourceBundle('en', 'translation', { 'test.pie.healthy': 'Healthy' }, true, true)
  i18n.addResourceBundle('it', 'translation', { 'test.pie.healthy': 'In salute' }, true, true)
})
afterEach(() => {
  cleanup()
  pieProps.length = 0
  void setLocale('en')
})

type LegendShape = { color?: { labelFormatter?: (category: unknown) => string } }

const draw = (data: Partial<PieChartWidgetData>) => {
  render(<PieChart resourcesRefs={{ items: [] }} uid='p' widget={{} as never} widgetData={{ angleField: 'v', colorField: 'k', data: [{ k: 'Healthy', v: 3 }, { k: 'Failed', v: 1 }], ...data }} />)
  expect(pieProps.length).toBeGreaterThan(0)

  return pieProps[pieProps.length - 1]
}

describe('PieChart legendLabels', () => {
  it('words the listed categories and leaves the others as the data names them', () => {
    const legend = draw({ legendLabels: [{ label: 'In salute', value: 'Healthy' }] }).legend as LegendShape
    expect(legend.color?.labelFormatter?.('Healthy')).toBe('In salute')
    expect(legend.color?.labelFormatter?.('Failed')).toBe('Failed')
  })

  it('follows the viewer language through labelKey', async () => {
    const data = () => (resolveMessageKeys({ legendLabels: [{ label: 'Healthy', labelKey: 'test.pie.healthy', value: 'Healthy' }] }) as Partial<PieChartWidgetData>)
    expect(((draw(data()).legend as LegendShape).color?.labelFormatter)?.('Healthy')).toBe('Healthy')
    cleanup()
    await setLocale('it')
    expect(((draw(data()).legend as LegendShape).color?.labelFormatter)?.('Healthy')).toBe('In salute')
  })

  it('the data and the colour scale keep the category by its own value', () => {
    const props = draw({ colorMap: { Healthy: 'green' }, legendLabels: [{ label: 'In salute', value: 'Healthy' }] })
    expect((props.data as { k: string }[]).map((row) => row.k)).toEqual(['Healthy', 'Failed'])
    expect((props.scale as { color: { domain: string[] } }).color.domain).toContain('Healthy')
  })

  it('without legendLabels the legend has no formatter at all', () => {
    expect(((draw({}).legend as LegendShape).color)).not.toHaveProperty('labelFormatter')
  })
})
