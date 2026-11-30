// @vitest-environment jsdom
/**
 * A diagram wider than its box scrolls INSIDE the box (the design system's rule), and is never cut.
 *
 * Seen live (trace page, a ~415px column, `direction: TB`, `density: compact`): a fan-out put two
 * siblings side by side in one rank, the drawing was wider than the column, and the last card was
 * cut mid-name ("krateo-agent-g") with nothing to scroll. The cause was the box itself: it clipped
 * (`overflow: hidden`, by way of the G6 layer) and the canvas was only ever as wide as the box, so
 * the rest of the drawing was reachable only by dragging.
 *
 * jsdom lays nothing out and does not apply the widget's stylesheet, so this reads what jsdom can:
 * the stylesheet's own rule, applied to the box (the module's class names are hashed, so the rule is
 * re-keyed to the box's test id), and the width the box's content declares, which is what a browser
 * turns into `scrollWidth`.
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import type * as Graphs from '@ant-design/graphs'
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { graphLayout, NATURAL_PADDING, type GraphEdge } from '../../components/DependencyGraph'
import { graphDouble } from '../../components/DependencyGraph/flowGraphDouble'

import { ARCHITECTURE_DENSITY, architectureFit, architectureShape, toArchitectureGraphData } from './architectureVariant'
import FlowChart, { type FlowChartData } from './FlowChart'

vi.mock('@ant-design/graphs', () => import('../../components/DependencyGraph/flowGraphDouble'))
vi.mock('@antv/g6-extension-react', () => ({ ReactNode: vi.fn() }))

const REFS = { items: [] }
const LONG = 'krateo-agent-gateway-platform-with-a-very-long-name'

const service = (uid: string, parents: string[] = []): FlowChartData[number] => ({
  detail: '1 span',
  kind: 'Service',
  name: uid,
  names: [uid],
  parentRefs: parents.map((parent) => ({ uid: parent })),
  state: 'done',
  uid,
})

// A→B, A→C, and C has the long name: B and C are siblings in one rank.
const FAN_OUT: FlowChartData = [service('a'), service('b', ['a']), service(LONG, ['a'])]
const THREE_SIBLINGS: FlowChartData = [...FAN_OUT, service('d', ['a'])]

// LR reads along the chain, so its overflow is a long chain, not siblings.
const CHAIN: FlowChartData = [service('a'), service('b', ['a']), service('c', ['b']), service(LONG, ['c'])]

const NARROW = 415

beforeEach(() => {
  graphDouble.reset()
  vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(NARROW)
  vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(360)
  // The widget's own stylesheet, on the box (jsdom applies no CSS module).
  const css = readFileSync(join(__dirname, 'FlowChart.module.css'), 'utf8').replaceAll('.architecture', "[data-testid='architecture-graph-box']")
  const style = document.createElement('style')
  style.textContent = css
  document.head.append(style)
})

afterEach(() => {
  cleanup()
  document.head.querySelectorAll('style').forEach((style) => style.remove())
  vi.restoreAllMocks()
})

const draw = (data: FlowChartData, extra: Record<string, unknown>) =>
  render(<FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data, variant: 'architecture', ...extra }} />)

const box = () => screen.getByTestId('architecture-graph-box')
/** The box's [overflow-x, overflow-y]: the stylesheet writes the `overflow` shorthand, which jsdom does not expand. */
const overflowOf = (element: HTMLElement): [string, string] => {
  const [x = '', y = x] = getComputedStyle(element).overflow.split(/\s+/)
  return [x, y]
}
/** The element DependencyGraph's own box: the one that holds the canvas, and sets the scrollable width. */
const content = () => box().querySelector<HTMLElement>('[style*="height: inherit"]')!

/** The drawing's width as the widget adapts it to the narrow box — what the content must be able to hold. */
const graphWidth = (data: FlowChartData, extra: { density?: 'compact' | 'regular'; direction: 'LR' | 'TB' }) => {
  const { edges, nodes } = toArchitectureGraphData(data)
  const fit = architectureFit(architectureShape(nodes, edges), { box: [NARROW, 360], ...extra })
  return { canvasWidth: fit.size[0] / fit.scale, width: Math.ceil(fit.size[0] + 2 * NATURAL_PADDING) }
}

describe.each([
  ['TB compact (the trace page)', { density: 'compact', direction: 'TB' } as const, THREE_SIBLINGS],
  ['LR compact', { density: 'compact', direction: 'LR' } as const, CHAIN],
  ['LR regular', { density: 'regular', direction: 'LR' } as const, CHAIN],
  ['TB regular', { density: 'regular', direction: 'TB' } as const, THREE_SIBLINGS],
])('a drawing wider than its box: %s', (_name, extra, wide) => {
  it('draws every card with its full name', () => {
    draw(wide, extra)
    expect(within(box()).getAllByRole('group').map((card) => card.getAttribute('aria-label'))).toEqual(
      expect.arrayContaining([expect.stringContaining(LONG)]),
    )
    expect(within(box()).getAllByTitle(new RegExp(LONG)).length).toBeGreaterThan(0)
  })

  it('scrolls horizontally inside its own box, never clipping', () => {
    // The layout agrees with the arithmetic here (LR's is exact; a fan-out is one rank).
    graphDouble.boundsWidth = graphWidth(wide, extra).canvasWidth
    draw(wide, extra)
    expect(box().dataset.overflows).toBe('true')
    expect(overflowOf(box())[0]).toBe('auto')
    // The content is as wide as the drawing: that is the box's scrollWidth in a browser.
    const declared = Number.parseFloat(content().style.minWidth)
    expect(declared).toBeGreaterThanOrEqual(graphWidth(wide, extra).width)
  })

  it('is reachable by keyboard and named', () => {
    draw(wide, extra)
    expect(box().getAttribute('tabindex')).toBe('0')
    expect(box().getAttribute('role')).toBe('region')
    expect(box().getAttribute('aria-label')).toBeTruthy()
  })
})

describe('a drawing that fits', () => {
  it('CONTROL: adds no scroll, no tab stop and no minimum width', () => {
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1200)
    draw(FAN_OUT, { density: 'compact', direction: 'TB' })
    expect(box().dataset.overflows).toBeUndefined()
    expect(overflowOf(box())[0]).not.toBe('auto')
    expect(box().getAttribute('tabindex')).toBeNull()
    expect(content().style.minWidth).toBe('')
  })
})

describe('a rank-skipping edge: the width is the layout\'s, not the arithmetic\'s', () => {
  // A→B→C and A→C. The arithmetic counts one card per rank (TB: one card wide); dagre gives the
  // skipping edge a lane, so the real drawing is wider and its rightmost card is the one an estimate would cut.
  const SKIP: FlowChartData = [service('a'), service('b', ['a']), service('c', ['a', 'b'])]
  const TB = { density: 'compact', direction: 'TB' } as const

  /** dagre's real cards' bounding-box width, through the same options DependencyGraph hands G6 (as architectureGraphSize.layout.test does). */
  const dagreWidth = async (): Promise<number> => {
    const { G6 } = await vi.importActual<typeof Graphs>('@ant-design/graphs')
    const { nodeSize, spacing } = ARCHITECTURE_DENSITY.compact
    const edges: GraphEdge<unknown>[] = [{ id: 'a-b', source: 'a', target: 'b' }, { id: 'b-c', source: 'b', target: 'c' }, { id: 'a-c', source: 'a', target: 'c' }]
    const { type: _type, ...options } = graphLayout(edges, { direction: 'TB', spacing }) as Record<string, unknown>
    const layout = new G6.DagreLayout({ ...options, nodeSize })
    await layout.execute({ edges, nodes: ['a', 'b', 'c'].map((id) => ({ id })) })
    const xs: number[] = []
    layout.forEachNode((node) => { xs.push(Number(node.x)) })
    return Math.max(...xs) - Math.min(...xs) + nodeSize[0]
  }

  it('sizes the canvas from the laid-out extent and scrolls where the estimate says it fits', async () => {
    const estimate = graphWidth(SKIP, TB)
    const real = await dagreWidth()
    // The premise: the arithmetic is under dagre's drawing. If dagre ever agrees, this test says so.
    expect(real).toBeGreaterThan(estimate.canvasWidth)
    // A box exactly as wide as the ESTIMATE needs: the old code saw a fit and cut the card.
    const boxWidth = estimate.width
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(boxWidth)
    graphDouble.boundsWidth = real
    draw(SKIP, TB)
    // The extent arrives once the layout has been placed, a tick after the first render.
    await vi.waitFor(() => expect(box().dataset.overflows).toBe('true'))
    expect(getComputedStyle(box()).overflow).toContain('auto')
    expect(Number.parseFloat(content().style.minWidth)).toBe(Math.ceil(real + 2 * NATURAL_PADDING))
    expect(box().getAttribute('tabindex')).toBe('0')
  })

  it('CONTROL: where the layout agrees with the arithmetic, a box that fits stays unscrolled', () => {
    const estimate = graphWidth(SKIP, TB)
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(estimate.width)
    graphDouble.boundsWidth = estimate.canvasWidth
    draw(SKIP, TB)
    expect(box().dataset.overflows).toBeUndefined()
    expect(content().style.minWidth).toBe('')
  })
})

describe('inside a flex parent that clips', () => {
  it('the box itself is the scroller: it cannot grow past its parent, so the parent never has to clip it', () => {
    const { container } = render(
      <div style={{ display: 'flex', overflowX: 'hidden', width: `${NARROW}px` }}>
        <FlowChart resourcesRefs={REFS} uid='fc' widgetData={{ data: THREE_SIBLINGS, density: 'compact', direction: 'TB', variant: 'architecture' }} />
      </div>,
    )
    const scroller = container.querySelector<HTMLElement>("[data-testid='architecture-graph-box']")!
    const style = getComputedStyle(scroller)
    expect(scroller.parentElement!.style.overflowX).toBe('hidden')
    // jsdom has no layout engine: these are the three properties that decide it in a browser.
    expect(style.minWidth).toBe('0')
    expect(style.maxWidth).toBe('100%')
    expect(overflowOf(scroller)[0]).toBe('auto')
  })
})
