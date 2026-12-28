import { lazyWidget } from '../lazyWidget'
import { defineWidget } from '../widget-module'

// Lazy: code-splits the graph library (G6); loaded on first render.
const FlowChart = lazyWidget(() => import('./FlowChart'))

export default defineWidget({ component: FlowChart, kind: 'FlowChart', preload: FlowChart.preload })
