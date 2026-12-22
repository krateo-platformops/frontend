// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const columnDraws: unknown[] = []

vi.mock('@ant-design/plots', () => ({
  Column: (props: unknown) => {
    columnDraws.push(props)
    return null
  },
}))

/** The container has not been measured yet: its width is still 0. */
vi.mock('../../hooks/useMeasuredWidth', () => ({
  useMeasuredWidth: () => ({ ref: () => undefined, width: 0 }),
}))

import BarChart from './BarChart'
import type { BarChartWidgetData } from './BarChart'

afterEach(() => {
  cleanup()
  columnDraws.length = 0
})

describe('BarChart before its container is measured', () => {
  it('draws nothing until the container has a width, so the first paint is never at a width the layout then changes', () => {
    const widgetData: BarChartWidgetData = { data: [{ calls: 3, slot: 'a' }], height: 220, xField: 'slot', yField: 'calls' }
    render(<BarChart resourcesRefs={{ items: [] }} uid='measured' widget={{} as never} widgetData={widgetData} />)
    expect(columnDraws).toHaveLength(0)
  })
})
