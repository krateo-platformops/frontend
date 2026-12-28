import { lazyWidget } from '../lazyWidget'
import { defineWidget } from '../widget-module'

// Lazy: code-splits the @ant-design/plots (G2) bundle; loaded on first render.
const BarChart = lazyWidget(() => import('./BarChart'))

export default defineWidget({ component: BarChart, kind: 'BarChart', preload: BarChart.preload })
