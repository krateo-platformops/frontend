import { useCallback, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from 'react'

import DependencyGraph, { NATURAL_PADDING, type GraphDirection, type GraphNode } from '../../components/DependencyGraph'
import { WidgetEmpty } from '../../components/WidgetStates'
import { useTranslation } from '../../i18n'
import type { WidgetProps } from '../../types/Widget'

import ArchitectureStateNode from './ArchitectureStateNode'
import {
  architectureEdgeAppearance,
  architectureFit,
  architectureNodeSize,
  architectureShape,
  toArchitectureGraphData,
  wrappedFit,
  type ArchitectureDensity,
} from './architectureVariant'
import styles from './FlowChart.module.css'
import type { FlowChart as WidgetType } from './FlowChart.type'
import FlowChartNodeElement from './FlowChartNodeElement'
import FlowLegend from './FlowLegend'
import { useArchitectureCardHeight } from './useArchitectureCardHeight'
import { hasInferredEdge, inferredEdgeAppearance, toGraphData } from './utils'

export type FlowChartWidgetData = WidgetType['spec']['widgetData']
export type FlowChartData = FlowChartWidgetData['data']
export type FlowChartNodeData = NonNullable<FlowChartData>[number]

/**
 * THE BOX DAGRE RESERVES, AND IT MUST MATCH THE CARD.
 *
 * This said [300, 140] while FlowChartNodeElement.module.css painted a 400px card (+10px padding
 * +1px border = 422px under content-box). dagre packed 300px boxes with a 60px column gap, so every
 * card overhung its own reserved area by ~120px — drawing on top of its own outbound edges and into
 * the next column. That was the reported "nodes overlap links", and it was never a
 * layout-algorithm problem.
 *
 * The card now uses border-box and fills this width exactly (see the CSS), so this array is the
 * single source of truth for node geometry. Change it here, not there. The rest of C19 — edge
 * shape, layout, ports — is shared, in components/DependencyGraph/graphConfig.ts.
 */
const NODE_SIZE: [number, number] = [400, 150]

/** A top-to-bottom graph is as tall as its drawing up to this many ranks; deeper, the box stops here and the rest sits under a fade. */
export const TB_RANK_CAP = 8

const renderNode = ({ data }: GraphNode<FlowChartNodeData>) => <FlowChartNodeElement data={data} />

/** The compact card's renderer, a module constant: a new renderNode is a re-layout. */
const renderCompactNode = ({ data }: GraphNode<FlowChartNodeData>) => <ArchitectureStateNode data={data} density='compact' />

interface VariantProps {
  data: FlowChartData
  uid: string
}

interface ArchitectureProps extends VariantProps {
  direction: GraphDirection
  /** The CR's own choice; absent, the card is regular and may step down to compact to fit. */
  density?: ArchitectureDensity
}

/**
 * `variant: architecture` — a chart's topology in the state the composition is in (S11). It differs
 * from the resource variant in three ways, each deliberate:
 *
 *   - THEMED. Its edges take the tokens and follow the portal theme. The resource variant keeps G6's
 *     own colours, because moving it is a visual change to every FlowChart CR already published.
 *   - FITTED TO ITS BOX, NEVER PAST THE TYPE FLOOR (`fit="natural"` plus `architectureFit`). The
 *     cards are designed at 240×84 and must stay readable; `view` would magnify a one-resource chart
 *     and shrink a wide one under the floor. Instead a graph too long for its box closes its rank
 *     gaps, then takes the compact card, then scales — each only as far as the box needs, and the
 *     scale no further than the floor. Only past that is it wider than the box: it keeps its first
 *     state in view, and the rest is dragged into view, or tabbed to, since each card takes focus and
 *     a focused card is panned into view (ArchitectureStateNode).
 *   - EDGES INTO A WITHHELD NODE ARE DASHED: that dependency has not been reached yet.
 *   - LEFT TO RIGHT, ONE BASELINE (`arrangement="baseline"`, baselineLayout.ts). The main chain — the
 *     longest path in dependency order — is one straight row; an edge that skips ranks arcs over it,
 *     never through a card; branches stack under it. And the box is as tall as that drawing (plus the
 *     placement's margins), not a fixed 360px with the cards floating in the middle of it. TB keeps
 *     dagre and its fixed box: its fit closes the rank gap DOWN the box, which needs a height to fit
 *     into, and the trace page's call graphs are where dagre's own handling has been checked.
 *
 *   - EVERY NAME IN FULL. The regular card wraps its name rather than cut it, so a long name makes a
 *     taller card — and the layout reserves ONE box per node, the same for all. So the cards are
 *     drawn first out of sight (`useArchitectureCardHeight`: the card's own lines and stylesheet),
 *     the tallest is measured, and every card is drawn, and laid out, at that height: no taller card
 *     runs into its neighbour, and the rows stay one height. The graph is created once the fonts
 *     have arrived and the cards are measured in them, so it is laid out once.
 *
 * `direction` and `density` (both optional) are for a box narrower than the chain is long. The trace
 * page's services column is ~415px: three 240px cards left to right are 1040px, so only the first was
 * in view. TB compact draws one 180×56 card per row, and is as wide as its broadest row. A density
 * the CR sets is kept (the adaptation only closes gaps and scales it); one it leaves out is regular,
 * stepping down to compact when the box needs it. `direction` is the CR's, always.
 */
const ArchitectureFlowChart = ({ data, density, direction, uid }: ArchitectureProps) => {
  const { t } = useTranslation()
  const graphData = useMemo(() => toArchitectureGraphData(data), [data])
  const shape = useMemo(() => architectureShape(graphData.nodes, graphData.edges), [graphData])
  const empty = graphData.nodes.length === 0
  const box = useRef<HTMLDivElement>(null)
  // The box's [clientWidth, clientHeight]; null until it has been measured once.
  const [boxSize, setBoxSize] = useState<[number, number] | null>(null)
  // The drawing's [width, height] on screen as the layout made it; null until the first placement.
  const [drawn, setDrawn] = useState<[number, number] | null>(null)
  // EVERY NAME IN FULL (see above): the tallest card, what every regular card is drawn and laid out at.
  const { height: cardHeight, measured, probe } = useArchitectureCardHeight(graphData.nodes)

  // ADAPT, NEVER CLIP (architectureVariant's `architectureFit`): the box is measured, here and on
  // every resize, and the graph drawn with the gap, the card and the scale that fit it — or, past
  // the type floor, as small as it may be, with portal#310's fade saying that there is more.
  //
  // Measured, not assumed: the box comes from the element, the drawn size from the node geometry,
  // because the canvas is G6's and its content bounds are not ours to read from here. The first
  // measure runs before the browser paints, and the graph is created only after it, so G6 lays the
  // graph out once, already adapted, rather than at true size and then again.
  useLayoutEffect(() => {
    const element = box.current
    if (!element) { return }
    const measure = () => {
      const width = element.clientWidth
      const height = element.clientHeight
      setBoxSize((known) => (known?.[0] === width && known[1] === height ? known : [width, height]))
    }
    measure()
    // ResizeObserver is absent in jsdom unless a test installs one; the first measure already ran,
    // so a missing observer costs responsiveness to a resize, never the initial state.
    if (typeof ResizeObserver === 'undefined') { return }
    const observer = new ResizeObserver(measure)
    observer.observe(element)
    return () => observer.disconnect()
  }, [empty])

  const fit = useMemo(
    () => architectureFit(shape, { box: boxSize ?? [0, 0], cardHeight, density, direction }),
    [boxSize, cardHeight, density, direction, shape],
  )
  // NO EDGES, AND MORE THAN A ROW OF THE BOX HOLDS: wrapped into rows (`wrappedFit`), at a card the box
  // holds two of across. Otherwise the fit above: one row (a graph without dependencies has one rank)
  // that scrolls. Needs the measured box, like the fit.
  const wrap = useMemo(
    () => (graphData.edges.length === 0 && graphData.nodes.length > 1 && boxSize && fit.overflows && fit.step !== 'unmeasured'
      ? wrappedFit(graphData.nodes.length, boxSize[0], density, cardHeight)
      : null),
    [boxSize, cardHeight, density, fit.overflows, fit.step, graphData],
  )
  const drawing = wrap ?? fit
  const drawnDensity = drawing.density
  const drawnSpacing = drawing.spacing
  const drawnScale = wrap ? 1 : fit.scale
  // A new renderer is a re-layout: it changes only with the height, which is a re-layout anyway.
  const renderRegularNode = useCallback(
    ({ data: node }: GraphNode<FlowChartNodeData>) => <ArchitectureStateNode data={node} height={cardHeight} />,
    [cardHeight],
  )
  // The box's height is the drawing's, at the fit's card, gaps and scale, with the placement's margin
  // above and below — so `placeAtNaturalSize` centres it, and no fixed height leaves it floating. In LR
  // and when wrapped; TB's layered graph is fitted to a fixed 360px.
  // TB's box is the drawing's too, at the cards' own gaps (the fit given a box as tall as it likes), up to TB_RANK_CAP ranks'
  // worth: a three-node chain shows all three, and a deep one stops at the cap, where the fit closes gaps and the fade begins.
  const tbOwn = useMemo(
    () => (direction === 'TB' && !wrap ? architectureFit(shape, { box: [boxSize?.[0] ?? 0, Number.MAX_SAFE_INTEGER], cardHeight, density, direction }) : null),
    [boxSize, cardHeight, density, direction, shape, wrap],
  )
  // Each rank past the cap is one card and one gap of the drawing (scaled as the fit scaled it); the cap's own height is what is left.
  const tbRankStep = tbOwn ? (architectureNodeSize(tbOwn.density, cardHeight)[1] + tbOwn.rankGap) * tbOwn.scale : 0
  const tbHeight = tbOwn ? tbOwn.size[1] - Math.max(0, shape.ranks - TB_RANK_CAP) * tbRankStep : 0
  let heightOf = tbOwn ? tbHeight : fit.size[1]
  if (wrap) { heightOf = wrap.size[1] }
  const height = { '--architecture-height': `${Math.ceil(heightOf + 2 * NATURAL_PADDING)}px` } as CSSProperties

  // A drawing wider than its box scrolls inside it (the design system's rule), at true size: the
  // canvas is made as wide as the drawing and the box scrolls to it, so no card is cut. Only once
  // the box is measured: an unmeasured box decides nothing.
  const overflowing = wrap
    ? wrap.size[0] + 2 * NATURAL_PADDING > (boxSize?.[0] ?? 0)
    : fit.overflows || (drawn !== null && drawn[0] + 2 * NATURAL_PADDING > (boxSize?.[0] ?? 0))
  const scrolls = overflowing && fit.step !== 'unmeasured'
  // The canvas is as wide as the drawing the LAYOUT made (`drawn`, reported after each placement),
  // not architectureFit's arithmetic, which is under by a lane where an edge skips a rank.
  const scrollWidth = Math.ceil((drawn ? drawn[0] : (wrap ?? fit).size[0]) + 2 * NATURAL_PADDING)
  const scrollProps = scrolls ? { 'aria-label': t('app.widgets.flowchart.scrolls'), role: 'region', tabIndex: 0 } : {}

  if (empty) {
    return <WidgetEmpty description={t('app.widgets.flow.none')} />
  }

  const legend = graphData.edges.some((edge) => edge.data?.inferred === true) ? <FlowLegend /> : null

  return (
    <>
      <div
        className={styles.architecture}
        // `data-overflows` turns the box's horizontal scroll on (FlowChart.module.css). The bottom
        // fade (`data-overflows-below`) is decorative: TB's rows past the box are dragged or Tabbed into view.
        data-overflows={overflowing ? 'true' : undefined}
        data-overflows-below={!wrap && fit.overflowsBelow ? 'true' : undefined}
        data-testid='architecture-graph-box'
        key={uid}
        {...scrollProps}
        ref={box}
        style={height}
      >
        {probe}
        {/* Created once both are known, so G6 lays the graph out once: the box, and the card's height in its own face. */}
        {boxSize && measured
          ? (
            <DependencyGraph
              arrangement={wrap ? 'wrapped' : 'baseline'}
              columns={wrap?.columns}
              direction={direction}
              edgeAppearance={architectureEdgeAppearance}
              edges={graphData.edges}
              fit='natural'
              minWidth={scrolls ? scrollWidth : undefined}
              nodeSize={architectureNodeSize(drawnDensity, cardHeight)}
              nodes={graphData.nodes}
              onExtent={setDrawn}
              renderNode={drawnDensity === 'compact' ? renderCompactNode : renderRegularNode}
              spacing={drawnSpacing}
              zoom={drawnScale}
            />
          )
          : null}
      </div>
      {legend}
    </>
  )
}

/**
 * `variant: resource`, the default: one card per live object. Unchanged by the architecture variant,
 * and it ignores `direction` and `density`: its 400×150 card is scaled to fill the box (`view`), so
 * it has no true-size overflow for either to solve, and honouring them would restyle every resource
 * FlowChart already published.
 */
const ResourceFlowChart = ({ data, uid }: VariantProps) => {
  const { t } = useTranslation()
  // Memoised on the CR's data so a host re-render is not a new graph (and not a re-layout).
  const graphData = useMemo(() => toGraphData(data), [data])

  if (!data || graphData.nodes.length === 0) {
    return <WidgetEmpty description={t('app.widgets.flow.none')} />
  }

  const inferred = hasInferredEdge(graphData.edges)

  return (
    <div className={styles.flowChart} key={uid}>
      {/* themed={false}: the canvas keeps G6's own light-theme colours, as it always has (it never
          followed the portal theme). Moving it onto the tokens is a visual change, and ships as one. */}
      <DependencyGraph
        // Only a graph with an inferred edge gets an appearance: every other graph's edge options stay C19's object, key for key.
        edgeAppearance={inferred ? inferredEdgeAppearance : undefined}
        edges={graphData.edges}
        nodeSize={NODE_SIZE}
        nodes={graphData.nodes as GraphNode<FlowChartNodeData>[]}
        renderNode={renderNode}
        themed={false}
      />
      {inferred ? <FlowLegend /> : null}
    </div>
  )
}

const FlowChart = ({ uid, widgetData }: WidgetProps<FlowChartWidgetData>) => {
  const { data, density, direction, variant } = widgetData
  // A value this build does not know falls back to the default, as an unknown `state` does: for
  // density that is "not set", which may step down to compact; a spelled-out `regular` may not.
  const chosen = density === 'compact' || density === 'regular' ? density : undefined
  return variant === 'architecture'
    ? <ArchitectureFlowChart data={data} density={chosen} direction={direction === 'TB' ? 'TB' : 'LR'} uid={uid} />
    : <ResourceFlowChart data={data} uid={uid} />
}

export default FlowChart
