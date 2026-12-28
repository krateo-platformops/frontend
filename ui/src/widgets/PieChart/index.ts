import { lazyWidget } from '../lazyWidget'
import { defineWidget } from '../widget-module'

// Lazy: code-splits the @ant-design/plots (G2) bundle; loaded on first render.
const PieChart = lazyWidget(() => import('./PieChart'))

export default defineWidget({ component: PieChart, kind: 'PieChart', preload: PieChart.preload })
