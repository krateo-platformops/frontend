import PieChart from '../src/widgets/PieChart/PieChart'

import type { Fixtures } from './harness'

const data = [
  { count: 12, status: 'Healthy' },
  { count: 3, status: 'Needs attention' },
]

/**
 * `?fixture=pie-height&height=160&legend=bottom|right&width=420`: a PieChart of that `height`, alone in a box of that width.
 * pieChartHeight.spec.ts measures the canvas the chart draws and the box that holds it.
 */
export const pieHeight = (height: number, legend: 'bottom' | 'right', width: number) => (
  <div data-testid='pie' style={{ width }}>
    <PieChart
      resourcesRefs={{ items: [] }}
      uid='pie'
      widget={{} as never}
      widgetData={{ angleField: 'count', colorField: 'status', data, height, colorMap: { Healthy: 'green', 'Needs attention': 'red' }, innerRadius: 60, legend: true, legendPosition: legend } as never}
    />
  </div>
)

export const fixtures: Fixtures = {
  'pie-height': (params) => pieHeight(Number(params.get('height') ?? 160), params.get('legend') === 'right' ? 'right' : 'bottom', Number(params.get('width') ?? 420)),
}
