/**
 * The dependency graph's geometry and colours — design rule C19, defined ONCE (C24).
 *
 * WHY A MODULE OF ITS OWN. These settings lived inline in `widgets/FlowChart/FlowChart.tsx`, which
 * was the only graph. The Blueprint Builder draws a second one (a chart's resources and their
 * `dependsOn` edges), and C24 forbids a copy that agrees today and drifts tomorrow. Everything a
 * graph needs that is NOT about its node card lives here: the edge shape, the layered layout, the
 * ports, the viewport, per-edge `minlen`, and the token colours. The card and its box size stay
 * with each caller, because the box is the card's geometry (C19: the layout `size` must match the
 * node's CSS box, so it is declared beside the card that paints it).
 *
 * Pure (no React, no DOM): the options are data, so a node-env test can feed the SAME layout
 * config to the real dagre layout G6 runs and check where the columns land.
 */
import type { FlowGraphOptions, G6 } from '@ant-design/graphs'
import type { ReactNode } from 'react'

import { themeColors } from '../../theme/palette'
import type { ThemeMode } from '../../theme/tokens'

import { BASELINE_EDGE, BASELINE_LAYOUT, baselineLayout, baselineRoute, type BaselinePathCommand, type BaselinePlacement } from './baselineLayout'
import { wrappedPositions } from './wrappedLayout'

/** A node as the graph draws it: its id and whatever the node card renders from. */
export interface GraphNode<N = Record<string, unknown>> {
  id: string
  data: N
  /**
   * G6 element states. On the data: the states the node STARTS in. In `renderNode`: the states it
   * is in NOW — a caller changes them on the live graph with `graph.setElementState` (via
   * `graphRef`), and G6 redraws the element with its new states and no layout pass, so the card
   * re-renders and nothing moves. A React card has no G6 shape style to change, so it draws its
   * own states from this list.
   */
  states?: string[]
}

/**
 * A directed edge, drawn from `source` to `target`.
 *
 * `id` SHOULD be set. Without one G6 names the edge `${source}-${target}`, so two edges between the
 * same pair — or `x-y → z` and `x → y-z` — collide, and G6's data store throws "already exists";
 * the library's error boundary then shows an error where the graph was.
 *
 * `data.minlen` is the fewest layout columns the edge must span (dagre's `minlen`, default 1).
 */
export interface GraphEdge<E = Record<string, unknown>> {
  id?: string
  source: string
  target: string
  data?: E & { minlen?: number }
  /** G6 element states the edge starts in — drawn with `EdgeStateStyles`, changed like a node's. */
  states?: string[]
}

/** What a caller may vary per edge. Colours are deliberately NOT here: they come from tokens. */
export interface EdgeAppearance {
  dashed?: boolean
  label?: string
}

/**
 * How an edge looks in each G6 element state a caller sets on the live graph — width and opacity,
 * never a colour. Colours are the palette's: a theme flip repaints the base style (`restyleEdges`)
 * and would leave a state colour in the old mode. Must be stable (a module constant), like every
 * other option input, or each render is a re-layout.
 */
export type EdgeStateStyles = Record<string, { lineWidth?: number; opacity?: number }>

/** The canvas colours, resolved to concrete values because G6 paints a canvas, not CSS. */
export interface GraphPalette {
  edge: string
  label: string
  labelBackground: string
}

/**
 * C19. Edges: ONE curve per parent, not an orthogonal bundle.
 *
 * @ant-design/graphs defaults edges to polyline + router:{type:'orth'}. An orthogonal router routes
 * every edge through a mid-x corridor — fine for a chain, ruinous for a fan-in: on /agents twelve
 * agents share one rank and one target, so all twelve vertical segments landed on the SAME line
 * inside a 60px gap and drew over each other. `cubic-horizontal` gives each parent its own curve,
 * so a fan-in reads as a fan.
 *
 * `router: false` is load-bearing: the library deep-merges its options, so omitting the key would
 * keep the inherited router:{type:'orth'} and the curve would still be squared off.
 */
export const GRAPH_EDGE_TYPE = 'cubic-horizontal'

/** The same curve for a graph whose ranks run top to bottom: it leaves downwards and arrives from above. */
export const GRAPH_EDGE_TYPE_TB = 'cubic-vertical'

/**
 * C19. dagre (layered, left-to-right). ranksep/nodesep were once the library's small-node values
 * while the cards were 400px wide, so columns sat closer together than the cards themselves. A
 * caller may turn it top to bottom and give its own gaps (`GraphFlow`); absent both, this object.
 */
export const GRAPH_LAYOUT = { nodesep: 32, rankdir: 'LR', ranksep: 160, type: 'dagre' } as const

/** Edges enter on the left and leave on the right — the reading direction of an LR layout. */
export const GRAPH_PORTS: { placement: 'left' | 'right' }[] = [{ placement: 'left' }, { placement: 'right' }]

/** …and in a TB layout they enter at the top and leave at the bottom. */
export const GRAPH_PORTS_TB: { placement: 'bottom' | 'top' }[] = [{ placement: 'top' }, { placement: 'bottom' }]

/**
 * Which way the ranks run. `LR`, C19's, is the default: one column per rank, left to right. `TB` is
 * one row per rank, top to bottom — for a box that is narrower than the chain is long, where LR
 * at true size shows the first card and little else.
 */
export type GraphDirection = 'LR' | 'TB'

/**
 * The gaps dagre leaves: `ranksep` between consecutive ranks (columns in LR, rows in TB), `nodesep`
 * between neighbours in one rank. Absent, C19's (GRAPH_LAYOUT). Smaller cards want smaller gaps, so
 * a caller with a compact card passes its own — a module constant, like every other option input.
 */
export interface GraphSpacing {
  nodesep: number
  ranksep: number
}

/**
 * Where the nodes go. `layered`, C19's and the default, is dagre. `baseline` is "one baseline, arcs
 * above" (`baselineLayout.ts`): the main chain on one row, skip edges arced over it, branches below —
 * left to right only, so with `direction: 'TB'` it is `layered`.
 */
export type GraphArrangement = 'baseline' | 'layered' | 'wrapped'

/** The layout's direction and gaps. Each is optional, and absent each is exactly C19's. */
export interface GraphFlow {
  direction?: GraphDirection
  spacing?: GraphSpacing
}

/** The baseline layout's G6 options: its gaps (named as dagre's, which they replace) and the computed centres. */
export interface BaselineLayoutOptions {
  [key: string]: unknown
  nodesep: number
  positions: Record<string, [number, number]>
  ranksep: number
  type: typeof BASELINE_LAYOUT
}

/**
 * The baseline placement for a graph at a card size and gaps (absent, C19's): the rank gap between
 * columns, the node gap between rows.
 */
export const baselineGraph = (
  nodes: readonly { id: string }[],
  edges: readonly GraphEdge<unknown>[],
  nodeSize: [number, number],
  spacing?: GraphSpacing,
): BaselinePlacement => baselineLayout(nodes, edges, {
  nodeSize,
  rankGap: spacing?.ranksep ?? GRAPH_LAYOUT.ranksep,
  rowGap: spacing?.nodesep ?? GRAPH_LAYOUT.nodesep,
})

/** The layout option for a baseline placement. */
export const baselineLayoutOptions = (placement: BaselinePlacement, spacing?: GraphSpacing): BaselineLayoutOptions => ({
  nodesep: spacing?.nodesep ?? GRAPH_LAYOUT.nodesep,
  positions: placement.positions,
  ranksep: spacing?.ranksep ?? GRAPH_LAYOUT.ranksep,
  type: BASELINE_LAYOUT,
})

/** Pan and zoom only. Selection is a click handler, not G6's `click-select` state. */
export const GRAPH_BEHAVIORS = ['drag-canvas', 'zoom-canvas']

/** A graph drawn at its true size pans and never zooms: the wheel is the page's (GraphFit). */
export const NATURAL_BEHAVIORS = ['drag-canvas']

/** …and G6's own centring at each render is instant, so `placeAtNaturalSize` follows no glide. */
export const NATURAL_AUTO_FIT = { animation: false, type: 'center' } as const

/** The dash an existence-only edge is drawn with, in px (on, off). */
export const DASHED_EDGE = [6, 4]

/**
 * Canvas colours from the design tokens for a mode — a map over `themeColors`, which owns the
 * mode → table choice. Edges use `faint` (AA-pinned and per-mode, so a line reads on both grounds
 * without competing with the cards); labels use `gray` on the surface colour. G6 needs concrete
 * values — a `var(--…)` means nothing on a canvas.
 */
export const graphPalette = (mode: ThemeMode): GraphPalette => {
  const tokens = themeColors(mode)
  return { edge: tokens.faint, label: tokens.gray, labelBackground: tokens.panelbg }
}

/**
 * The edge-style keys a palette sets — and ONLY those, so a theme flip can lay them over a live
 * graph's edge options without touching anything else (DependencyGraph's restyle).
 */
export const edgePaletteStyle = (palette: GraphPalette): Record<'labelBackgroundFill' | 'labelFill' | 'stroke', string> => ({
  labelBackgroundFill: palette.labelBackground,
  labelFill: palette.label,
  stroke: palette.edge,
})

/** An edge's `minlen`, or 1 — dagre's own default — for anything that is not a positive integer. */
export const edgeMinLen = (edge: { data?: Record<string, unknown> }): number => {
  const minlen = edge.data?.minlen
  return typeof minlen === 'number' && Number.isInteger(minlen) && minlen > 1 ? minlen : 1
}

const carriesMinLen = (edge: GraphEdge<unknown>): boolean => typeof edge.data?.minlen === 'number'

/**
 * The layout. `edgeMinLen` is added only when some edge asks for it, so a graph without per-edge
 * spans gets exactly the C19 object — and dagre's behaviour — it always had.
 *
 * WHY minlen AT ALL. dagre does not place a node by its distance from the roots: network-simplex
 * shortens edges, so a root whose only dependent sits two levels deep is pulled into column 1.
 * A caller that knows each node's level passes `minlen = level(target) − level(source)` and the
 * columns become the levels (measured against dagre 0.8.5 in `architectureGraph.layout.test.ts`).
 * @antv/layout's DagreLayout reads it per edge from the G6 edge datum (`edgeMinLen`).
 */
export const graphLayout = (edges: GraphEdge<unknown>[], flow: GraphFlow = {}): FlowGraphOptions['layout'] => {
  // Spread over C19's object, so the keys keep its order and a caller that passes neither gets it
  // unchanged — key for key, which FlowChart's tests hold it to.
  const layout = {
    ...GRAPH_LAYOUT,
    ...(flow.spacing ? { nodesep: flow.spacing.nodesep, ranksep: flow.spacing.ranksep } : {}),
    ...(flow.direction === 'TB' ? { rankdir: 'TB' as const } : {}),
  }
  return edges.some(carriesMinLen) ? { ...layout, edgeMinLen } : layout
}

/**
 * The edge options. Two independent layers over C19's `{ style: { router: false }, type }`:
 *
 *   - `appearance` (per-edge dash and label) is applied whenever it is given, palette or not.
 *     It is not a colour, so `themed={false}` is no reason to drop it — it once was, silently.
 *   - `palette`: the stroke (which the arrowhead inherits) and the label take token colours.
 *     Without one G6's own light-theme colours stand — what FlowChart has always drawn, in both
 *     portal modes.
 *
 *   - `states`: the per-state styles (`EdgeStateStyles`), only for a caller that sets states.
 *
 * With none of them — FlowChart — the options are exactly C19's object, key for key.
 */
export const graphEdgeOptions = <E >(
  palette: GraphPalette | null,
  appearance?: (edge: GraphEdge<E>) => EdgeAppearance,
  states?: EdgeStateStyles,
  direction: GraphDirection = 'LR',
  routes?: Record<string, BaselinePathCommand[]>,
): FlowGraphOptions['edge'] => {
  const style: Record<string, unknown> = { router: false }
  // The baseline layout's edges draw the paths it computed (baselineG6.ts).
  if (routes) {
    style.route = baselineRoute(routes)
  }
  if (appearance) {
    const look = (datum: G6.EdgeData): EdgeAppearance => appearance(datum as unknown as GraphEdge<E>)
    style.labelText = (datum: G6.EdgeData) => look(datum).label ?? ''
    style.lineDash = (datum: G6.EdgeData) => (look(datum).dashed ? DASHED_EDGE : 0)
  }
  if (palette) {
    Object.assign(style, { labelBackground: true, ...edgePaletteStyle(palette) })
  }
  const curve = direction === 'TB' ? GRAPH_EDGE_TYPE_TB : GRAPH_EDGE_TYPE
  const type = routes ? BASELINE_EDGE : curve
  return states ? { state: states, style, type } : { style, type }
}

/**
 * How the graph meets its box. `view` (FlowChart's, the default) scales it to fill the box. `natural`
 * draws it at zoom 1 — centred by G6 at each layout, then placed by `placeAtNaturalSize` — for cards
 * designed at a pixel size, which `view` magnifies or shrinks past the type floor.
 *
 * `natural` also means NO WHEEL ZOOM and NO GLIDE. zoom-canvas takes the page's scroll gesture:
 * over the Blueprint Builder's pane, one ordinary scroll toward Chart files shrank the 156×72 cards
 * to a smudge (up to ×0.5 per event) and did not scroll the page, and nothing on the page brings
 * zoom 1 back. And G6 ends every re-render with its autoFit, animated by default — an edit that kept
 * the node set slid an overflowing graph to centre, cutting off the first column, before
 * `placeAtNaturalSize` snapped it back. Drag to pan stays.
 */
export type GraphFit = 'natural' | 'view'

/**
 * The edge-drawing behaviour a caller may add (DependencyGraph's `edgeDraw`): G6's `create-edge`, by
 * drag, whose callbacks the caller owns. G6 draws a dashed line from the source while it is dragged
 * and adds NOTHING at the drop — `onCreate` answers undefined — because what an edge means is the
 * caller's to decide (a pending edge to accept, a refusal), and data added behind its back would be a
 * re-layout.
 */
export interface EdgeDrawBehavior {
  type: 'create-edge'
  key: string
  trigger: 'drag'
  style: { lineDash: number[] }
  enable: (event: { target?: { id?: unknown }; type?: string }) => boolean
  onCreate: (edge: { source: unknown; target: unknown }) => undefined
}

/** The key the drawing behaviour is registered under. */
export const DRAW_DEPENDENCY = 'draw-dependency'

export interface GraphOptionsInput<N, E> {
  /** Default `view`. */
  fit?: GraphFit
  nodes: GraphNode<N>[]
  edges: GraphEdge<E>[]
  renderNode: (node: GraphNode<N>) => ReactNode
  /** The box dagre reserves per node, [width, height]. It MUST equal the card's CSS box (C19). */
  nodeSize: [number, number]
  palette: GraphPalette | null
  edgeAppearance?: (edge: GraphEdge<E>) => EdgeAppearance
  edgeStates?: EdgeStateStyles
  /** Appended to the behaviours when given — absent, the behaviours are exactly C19's. */
  edgeDraw?: EdgeDrawBehavior
  /** Default `LR`. `TB` also turns the ports and the edge curve, so edges leave a card downwards. */
  direction?: GraphDirection
  /** The rank and node gaps. Absent, C19's. */
  spacing?: GraphSpacing
  /**
   * Where the nodes go. Default `layered` (dagre); `baseline` applies left to right only; `wrapped` is
   * for a graph with NO edges: its nodes in rows of `columns`, in either direction.
   */
  arrangement?: GraphArrangement
  /** `wrapped`: the cards across a row. */
  columns?: number
}

/** Whether a graph is drawn by the baseline layout: asked for, and left to right. */
export const usesBaseline = (arrangement: GraphArrangement | undefined, direction: GraphDirection | undefined): boolean =>
  arrangement === 'baseline' && direction !== 'TB'

/** Everything FlowGraph is given, from one place. */
export const buildGraphOptions = <N, E>(input: GraphOptionsInput<N, E>): FlowGraphOptions => {
  const { arrangement, columns, direction = 'LR', edgeAppearance, edgeDraw, edgeStates, edges, fit = 'view', nodeSize, nodes, palette, renderNode, spacing } = input
  const behaviors = fit === 'natural' ? NATURAL_BEHAVIORS : GRAPH_BEHAVIORS
  const baseline = usesBaseline(arrangement, direction) ? baselineGraph(nodes, edges, nodeSize, spacing) : null
  const layoutOf = (): FlowGraphOptions['layout'] => {
    if (baseline) { return baselineLayoutOptions(baseline, spacing) }
    if (arrangement === 'wrapped') {
      const gaps = spacing ?? { nodesep: GRAPH_LAYOUT.nodesep, ranksep: GRAPH_LAYOUT.ranksep }
      const positions = wrappedPositions(nodes.map(({ id }) => id), columns ?? nodes.length, { nodeSize, spacing: gaps })
      return { nodesep: gaps.nodesep, positions, ranksep: gaps.ranksep, type: BASELINE_LAYOUT }
    }
    return graphLayout(edges, { direction, spacing })
  }
  return {
    autoFit: fit === 'natural' ? NATURAL_AUTO_FIT : 'view',
    behaviors: edgeDraw ? [...behaviors, edgeDraw] : behaviors,
    data: { edges: edges as G6.EdgeData[], nodes: nodes as unknown as G6.NodeData[] },
    edge: graphEdgeOptions(palette, edgeAppearance, edgeStates, direction, baseline?.paths),
    layout: layoutOf(),
    node: {
      style: {
        // Each node is its OWN React root (g6-extension-react), so no context reaches the card —
        // only this closure does. Anything the card needs must travel in `data` or the closure.
        // G6 calls this again when `setElementState` changes the node's states (its default style
        // is recomputed per draw, with the datum as it is now), so the card re-renders in its new
        // states without a layout pass. `states` is passed only when set, so a caller that never
        // uses states sees the card input it always did.
        component: (datum: G6.NodeData) => renderNode({
          data: datum.data as N,
          id: String(datum.id),
          ...(datum.states?.length ? { states: [...datum.states] } : {}),
        }),
        ports: direction === 'TB' ? GRAPH_PORTS_TB : GRAPH_PORTS,
        size: nodeSize,
      },
      type: 'react',
    },
  }
}
