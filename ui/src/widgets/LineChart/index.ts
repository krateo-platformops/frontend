import { lazyWidget } from '../lazyWidget'
import { defineWidget } from '../widget-module'

// Lazy: the heavy @ant-design/plots (G2) bundle is code-split and loaded only
// when a LineChart actually renders; it does not suspend (widgets/lazyWidget.tsx).
const LineChart = lazyWidget(() => import('./LineChart'))

export default defineWidget({ component: LineChart, kind: 'LineChart', preload: LineChart.preload })
