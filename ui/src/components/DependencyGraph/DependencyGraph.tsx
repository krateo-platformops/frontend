/**
 * A left-to-right graph of things and what they depend on (top to bottom, by `direction`) — the
 * presentational half of `FlowChart`, extracted so a second surface (the Blueprint Builder's
 * architecture canvas) draws with the SAME machinery rather than a copy of it (C24). The geometry
 * and colours are in `graphConfig.ts`.
 *
 * WHAT IT ADDS OVER RENDERING `FlowGraph` DIRECTLY — each fixes a measured defect of the inline use:
 *
 *   - NO RE-LAYOUT ON A PARENT RE-RENDER. FlowGraph memoises on its whole `props` object, which is
 *     new on every render, and Graphin answers every new options object with `setOptions()` +
 *     `render()` — a full dagre pass and an `autoFit`. So any re-render of the host (a stepper
 *     click, a draft broadcast) reset the user's pan and zoom. Here the options are memoised on
 *     their real inputs and FlowGraph sits behind `memo`, so it re-renders only when those change.
 *     The caller's part of the bargain: `nodes`, `edges`, `nodeSize`, `renderNode` and
 *     `edgeAppearance` must be stable (module constants, `useMemo`, `useCallback`). A `graphRef`
 *     should be too: it does not re-lay out, but a new one is detached and re-attached.
 *   - TOKEN COLOURS THAT FOLLOW THE THEME. G6 defaults to its own light theme whatever the portal
 *     mode is. `themed` (the default) paints edges and labels from the design tokens and, when
 *     `data-theme` flips, REPAINTS the graph already on screen — new colours, same positions, same
 *     pan and zoom (see `restyleEdges`). `themed={false}` keeps G6's colours, which is what
 *     FlowChart has always drawn (its canvas never followed the portal theme; changing that is a
 *     visual change).
 *   - PER-EDGE minlen, so a caller can pin columns to levels (`graphLayout`).
 *   - NODE CLICK. `onNodeClick(id)` fires for G6's `node:click`. It is read through a ref, so an
 *     inline arrow does not count as a changed input. A node card that must be keyboard-operable
 *     should also render a real button wired through `renderNode`'s own closure: G6 hit-tests a
 *     forwarded DOM click at its pointer coordinates, and a key-activated click has none.
 *   - TRUE SIZE, IN A BOX THAT CHANGES (`fit="natural"`). FlowChart's fit scales the graph to fill
 *     its box; a caller whose cards are designed at a pixel size draws at zoom 1 instead (or at the
 *     `zoom` under 1 it asks for, when it knows how far its type floor allows), placed by
 *     `placeAtNaturalSize` after each layout. And G6 sizes its canvas from its container once — its
 *     own `autoResize` hears only the WINDOW — so a box resized by the page around it (the Agentiko
 *     rail opening) left the canvas at its old width: clipped when narrower, stranded in a corner when
 *     wider. With `natural`, the box is observed, and a new size resizes the canvas and places the
 *     graph again. A graph at true size can also be wider than its box, so a card focused past the
 *     edge is PANNED into view — never scrolled, which moved the cards off their edges. FlowChart's
 *     behaviour is unchanged.
 *   - EDGE DRAWING (`edgeDraw`). A drag from a node to another says "the first depends on the second":
 *     G6's `create-edge` behaviour, added only for a caller that asks. The whole node is the handle —
 *     a card is a <button>, and a port inside it could not be one. The drag's own first check runs
 *     `canStart` + `onStart`; the drop reports `onDrop(source, target)` and adds NO data (the caller
 *     decides what the edge is; data added here would be a re-layout); a drop on the source itself,
 *     or anywhere that is not a node, is `onCancel` — G6's own cancel says nothing, so a `pointerup`
 *     listener notices a gesture that ended without a drop. The callbacks are read through a ref, so
 *     the options — and the layout — do not change with them.
 *   - THE GRAPH HANDLE. `graphRef` receives the G6 Graph the moment G6 creates it (`onInit`) and
 *     is cleared when it is destroyed. NOT through FlowGraph's own forwarded ref: @ant-design/graphs
 *     2.1.1's BaseGraph fills that at its commit, before @antv/graphin's mount effect has created
 *     the graph, so it is set to null — and with FlowGraph behind `memo` nothing re-renders
 *     BaseGraph to fill it later. It stayed null for the life of the canvas.
 *
 * Empty data is the caller's to handle (FlowChart shows WidgetEmpty): this draws what it is given.
 */
import { FlowGraph, G6, type FlowGraphOptions } from '@ant-design/graphs'
import { ReactNode as G6ReactNode } from '@antv/g6-extension-react'
import { memo, useCallback, useEffect, useMemo, useRef, type ReactNode, type Ref } from 'react'

import { activeThemeMode, useDocumentThemeMode } from '../../theme/palette'

import { registerBaseline } from './baselineG6'
import {
  buildGraphOptions,
  DASHED_EDGE,
  DRAW_DEPENDENCY,
  edgePaletteStyle,
  graphPalette,
  type EdgeAppearance,
  type EdgeDrawBehavior,
  type EdgeStateStyles,
  type GraphArrangement,
  type GraphDirection,
  type GraphEdge,
  type GraphFit,
  type GraphNode,
  type GraphPalette,
  type GraphSpacing,
} from './graphConfig'
import { NATURAL_PADDING, placeAtNaturalSize, revealOffset } from './naturalViewport'

// Register the React custom-node type once so React components render as G6 nodes. Idempotent:
// the registry throws on a second registration, which is the "already registered" case.
try {
  G6.register(G6.ExtensionCategory.NODE, 'react', G6ReactNode)
} catch {
  /* already registered */
}
// …and the baseline layout's own layout and edge, for a caller that asks for `arrangement="baseline"`.
registerBaseline()

/** G6's `node:click` (NodeEvent.CLICK), spelled out so this module does not depend on the enum. */
const NODE_CLICK = 'node:click'

/** A G6 element id as the string the caller knows it by — or null for anything that is not one. */
const elementId = (value: unknown): string | null => (typeof value === 'string' || typeof value === 'number' ? String(value) : null)

/** G6's CommonEvent.POINTER_UP — the end of every gesture, a drop or not. */
const POINTER_UP = 'pointerup'

/**
 * G6's GraphEvent.BEFORE_DESTROY, spelled out likewise. Not AFTER_DESTROY: `graph.destroy()`
 * removes every listener before it emits that one, so a handler for it never runs.
 */
const BEFORE_DESTROY = 'beforedestroy'

/**
 * The events after which G6 has (re)configured its canvas layers: created, rendered, or given a new
 * renderer. Spelled out, like the two above.
 */
const CANVAS_CONFIGURED = ['aftercanvasinit', 'afterrender', 'afterrendererchange'] as const

interface CanvasLayers {
  getLayers?: () => Record<string, { getContextService?: () => { getDomElement?: () => unknown } } | undefined>
}

/**
 * G6 makes every canvas layer FOCUSABLE — `tabIndex = 1`, outline removed (runtime/canvas.ts,
 * configCanvasDom) — and a positive tabIndex outranks document order. So every graph put its four
 * layers first in the whole page's Tab order, ahead of the navigation: invisible, unnamed stops
 * before anything a person can use. The canvases are paint; what a keyboard reaches is the node
 * cards. Taken out of the Tab order and the accessibility tree each time G6 configures them.
 */
export const untabCanvases = (graph: Pick<G6.Graph, 'getCanvas'>): void => {
  const layers = (graph.getCanvas() as unknown as CanvasLayers | undefined)?.getLayers?.() ?? {}
  for (const layer of Object.values(layers)) {
    const element = layer?.getContextService?.().getDomElement?.()
    if (element instanceof HTMLElement) {
      element.tabIndex = -1
      element.setAttribute('aria-hidden', 'true')
    }
  }
}

/**
 * Give a caller's ref — object or callback — the graph, and return what takes it back: the
 * callback's own cleanup when it returned one (React 19 refs may), else `ref(null)`; for an
 * object, null, unless something else has been put there since.
 */
const attachRef = (ref: Ref<G6.Graph> | undefined, graph: G6.Graph): (() => void) => {
  if (typeof ref === 'function') {
    const cleanup = ref(graph)
    return typeof cleanup === 'function' ? cleanup : () => { ref(null) }
  }
  if (!ref) {
    return () => undefined
  }
  ref.current = graph
  return () => {
    if (ref.current === graph) { ref.current = null }
  }
}

/**
 * Repaint a live graph's edges in `palette` WITHOUT a re-layout. `setEdge` + `draw()` redraws the
 * elements where they stand; handing Graphin new options would `setOptions()` + `render()` — dagre
 * and `autoFit` again, i.e. the user's pan and zoom thrown away by a theme toggle.
 *
 * The colour keys are laid over the graph's OWN edge options, not rebuilt from graphConfig:
 * `setEdge` replaces the whole mapping, and the live one is FlowGraph's merge of its defaults
 * (arrowhead, line width, corner radius) with ours — rebuilding would drop the arrowheads.
 * A graph already in these colours (every mount: it was created with them) is left alone.
 */
const restyleEdges = (graph: G6.Graph, palette: GraphPalette): void => {
  const current = graph.getOptions().edge ?? {}
  const style = (current.style && typeof current.style === 'object' ? current.style : {}) as Record<string, unknown>
  const colours = edgePaletteStyle(palette)
  if (Object.entries(colours).every(([key, value]) => style[key] === value)) {
    return
  }
  graph.setEdge({ ...current, style: { ...style, ...colours } })
  void graph.draw()
}

/** Drawing an edge by dragging from one node onto another — see the header. */
export interface EdgeDraw {
  /** Whether a drag from this node may start an edge. */
  canStart: (id: string) => boolean
  onStart: (id: string) => void
  /** Dropped on another node: `source` is where the drag began. */
  onDrop: (source: string, target: string) => void
  /** Dropped on the canvas, on the source itself, or nowhere a drop counts. */
  onCancel: () => void
}

export interface DependencyGraphProps<N, E> {
  nodes: GraphNode<N>[]
  edges: GraphEdge<E>[]
  /** The node card. Rendered in the node's own React root: pass what it needs through the closure. */
  renderNode: (node: GraphNode<N>) => ReactNode
  /** [width, height] dagre reserves per node — MUST equal the card's CSS box (C19). */
  nodeSize: [number, number]
  onNodeClick?: (id: string) => void
  /** The G6 Graph, for element state changes that must not re-run the layout (`setElementState`). */
  graphRef?: Ref<G6.Graph>
  /** Paint edges and labels from the design tokens (default). false keeps G6's own colours. */
  themed?: boolean
  /** Per-edge dash and label. Colours are not overridable: they come from the tokens. */
  edgeAppearance?: (edge: GraphEdge<E>) => EdgeAppearance
  /**
   * How an edge looks in each element state the caller sets through `graphRef` — width and
   * opacity only. Absent, edges have no state styles (FlowChart: C19's edge object, key for key).
   */
  edgeStates?: EdgeStateStyles
  /** How the graph meets its box — `view` (default: fill it) or `natural` (zoom 1). See the header. */
  fit?: GraphFit
  /** Drawing an edge by drag. Absent, no drawing behaviour is added. */
  edgeDraw?: EdgeDraw
  /** Which way the ranks run — `LR` (default, C19) or `TB`. TB turns the ports and the edge curve too. */
  direction?: GraphDirection
  /** dagre's rank and node gaps. Absent, C19's. Must be stable (a module constant), or each render is a re-layout. */
  spacing?: GraphSpacing
  /**
   * Where the nodes go: `layered` (default, dagre — C19) or `baseline`, the main chain on one row with
   * skip edges arced above it and branches below (`baselineLayout.ts`). Left to right only: with
   * `direction="TB"` the graph is `layered`. The rank gap is `spacing.ranksep`, the row gap `nodesep`.
   */
  arrangement?: GraphArrangement
  /** `arrangement="wrapped"`: the cards across a row. A new value re-lays the graph out. */
  columns?: number
  /**
   * `natural` only: the zoom the graph is placed at, at most 1 (default 1). G6's camera, so pointer
   * hit-testing stays right; a change re-places the graph and is no re-layout. For a caller that
   * shrinks to fit its box down to its own type floor (FlowChart's architecture graph).
   */
  zoom?: number
  /**
   * `natural` only: the least width of the box the canvas fills, px. A caller whose box scrolls
   * horizontally (FlowChart's architecture variant) gives the drawing's width, so the canvas is as
   * wide as the drawing and the BOX scrolls to it — instead of the canvas being cut at the box's edge.
   */
  minWidth?: number
  /**
   * `natural` only: told the drawing's [width, height] on screen, as laid out, after every placement
   * (the layout's own bounds, not an estimate). Read through a ref: an inline arrow is not a changed input.
   */
  onExtent?: (size: [number, number]) => void
}

interface CanvasProps {
  options: FlowGraphOptions
  onInit: (graph: G6.Graph) => void
  onReady?: (graph: G6.Graph) => void
}

/**
 * FlowGraph behind `memo`: with stable props it does not re-render, so G6 does not re-lay out.
 * No `ref`: the graph handle comes from `onInit` (see the header).
 */
const GraphCanvas = memo(({ onInit, onReady, options }: CanvasProps) => (
  // `onReady` only when given: FlowChart's props stay exactly what they were (FlowChart.test).
  <FlowGraph {...options} onInit={onInit} {...(onReady ? { onReady } : {})} />
))
GraphCanvas.displayName = 'GraphCanvas'

/** Place a live graph at its true size (or `zoom`); a graph torn down mid-placement has nothing left to place. */
const placeNatural = (graph: G6.Graph, zoom: number, onExtent?: (size: [number, number]) => void): void => {
  if (!graph.destroyed) {
    placeAtNaturalSize(graph, NATURAL_PADDING, zoom)
      .then((size) => { if (!graph.destroyed) { onExtent?.(size) } })
      .catch(() => undefined)
  }
}

const DependencyGraph = <N, E = Record<string, unknown>>({
  arrangement,
  columns,
  direction,
  edgeAppearance,
  edgeDraw,
  edgeStates,
  edges,
  fit = 'view',
  graphRef,
  minWidth,
  nodeSize,
  nodes,
  onExtent,
  onNodeClick,
  renderNode,
  spacing,
  themed = true,
  zoom = 1,
}: DependencyGraphProps<N, E>) => {
  const mode = useDocumentThemeMode()
  const natural = fit === 'natural'
  const box = useRef<HTMLDivElement | null>(null)

  const clickRef = useRef(onNodeClick)
  useEffect(() => {
    clickRef.current = onNodeClick
  }, [onNodeClick])

  // Edge drawing: the caller's callbacks (read through a ref, like the click), and the gesture in
  // flight — the node it started on — between G6's first `enable` and the drop or the cancel.
  const drawRef = useRef(edgeDraw)
  useEffect(() => {
    drawRef.current = edgeDraw
  }, [edgeDraw])
  const gesture = useRef<string | null>(null)
  const drawing = !!edgeDraw
  const drawBehavior = useMemo((): EdgeDrawBehavior | undefined => (drawing
    ? {
      // Called twice per gesture: at the drag's start (no gesture yet) and at the drop (one is). A
      // SECOND start while one stands is G's stale drag — a press that left the canvas before its
      // drag began is still pending, and starts with the next — never a drop: refused.
      enable: (event) => {
        if (gesture.current !== null) { return event.type !== 'dragstart' }
        const id = elementId(event.target?.id)
        if (id === null || !drawRef.current?.canStart(id)) { return false }
        gesture.current = id
        drawRef.current.onStart(id)
        return true
      },
      key: DRAW_DEPENDENCY,
      onCreate: (edge) => {
        const source = gesture.current
        gesture.current = null
        if (source === null) { return undefined }
        const target = elementId(edge.target)
        if (target === null || target === source) {
          drawRef.current?.onCancel()
        } else {
          drawRef.current?.onDrop(source, target)
        }
        return undefined
      },
      style: { lineDash: DASHED_EDGE },
      trigger: 'drag',
      type: 'create-edge',
    }
    : undefined), [drawing])

  // The graph G6 created (null before onInit and after destroy), the caller's handle as of the
  // last commit, and what detaches the graph from that handle.
  const liveGraph = useRef<G6.Graph | null>(null)
  const handleRef = useRef(graphRef)
  const detachRef = useRef<(() => void) | null>(null)

  const bindHandle = useCallback(() => {
    detachRef.current?.()
    detachRef.current = liveGraph.current ? attachRef(handleRef.current, liveGraph.current) : null
  }, [])

  // Bound once, when G6 creates the graph (Graphin calls onInit from its mount effect, once); the
  // refs make a later callback or handle the one that is used.
  const onInit = useCallback((graph: G6.Graph) => {
    liveGraph.current = graph
    bindHandle()
    untabCanvases(graph)
    for (const event of CANVAS_CONFIGURED) {
      graph.on(event, () => { untabCanvases(graph) })
    }
    graph.on(BEFORE_DESTROY, () => {
      if (liveGraph.current === graph) {
        liveGraph.current = null
        bindHandle()
      }
    })
    graph.on(NODE_CLICK, (event: G6.IElementEvent) => {
      const id = event.target?.id
      if (id !== undefined) {
        clickRef.current?.(String(id))
      }
    })
    // A drag that ended with no drop on a node. G6's own drop runs in this same dispatch, before or
    // after this listener, and reports synchronously — so by the next microtask a drop has cleared
    // the gesture, and one still standing was a cancel.
    graph.on(POINTER_UP, () => {
      if (gesture.current === null) { return }
      queueMicrotask(() => {
        if (gesture.current === null) { return }
        gesture.current = null
        drawRef.current?.onCancel()
      })
    })
  }, [bindHandle])

  // A drag released OUTSIDE the canvas: G hears no pointerup, so create-edge would keep its source
  // (and its dashed line after the pointer) and take the NEXT drag's start for a drop. The window
  // hears it. Once the graph has had its chance — a task later, after the drop or the cancel above —
  // a gesture still standing is ended by a pointerup the graph is sent on its canvas: G6's own
  // cancel, and ours.
  useEffect(() => {
    if (!drawing) { return undefined }
    let timer: ReturnType<typeof setTimeout> | undefined
    const onUp = (): void => {
      if (gesture.current === null) { return }
      clearTimeout(timer)
      timer = setTimeout(() => {
        const graph = liveGraph.current
        if (gesture.current !== null && graph && !graph.destroyed) { graph.emit(POINTER_UP, { targetType: 'canvas' }) }
      }, 0)
    }
    // Esc mid-drag: the caller lets its drawing go, but the gesture here and create-edge's source
    // would stand, so releasing over a card afterwards still reported a drop — a pending edge the
    // person had just cancelled. Ended the same way, at once: a pointerup sent on the canvas.
    const onKey = (event: KeyboardEvent): void => {
      if (event.key !== 'Escape' || gesture.current === null) { return }
      const graph = liveGraph.current
      if (graph && !graph.destroyed) { graph.emit(POINTER_UP, { targetType: 'canvas' }) }
    }
    window.addEventListener('pointerup', onUp)
    window.addEventListener('keydown', onKey)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('keydown', onKey)
    }
  }, [drawing])

  // A caller that swaps its ref: the old one lets go, the new one gets the graph that exists.
  useEffect(() => {
    if (handleRef.current === graphRef) { return }
    handleRef.current = graphRef
    bindHandle()
  }, [bindHandle, graphRef])

  // The palette is READ when the options are built, not depended on: a theme flip must not be new
  // options, because Graphin answers new options with a full re-layout. New data still picks up
  // the mode active then. The flip itself repaints the live graph, below.
  const options = useMemo(
    () => buildGraphOptions({ arrangement, columns, direction, edgeAppearance, edgeDraw: drawBehavior, edgeStates, edges, fit, nodeSize, nodes, palette: themed ? graphPalette(activeThemeMode()) : null, renderNode, spacing }),
    [arrangement, columns, direction, drawBehavior, edgeAppearance, edgeStates, edges, fit, nodeSize, nodes, renderNode, spacing, themed],
  )

  // NATURAL: the zoom every placement uses, read through a ref so `onReady` stays one function (a new
  // one would be a new FlowGraph prop) and a new zoom re-places the live graph without a re-layout.
  const zoomRef = useRef(zoom)
  const extentRef = useRef(onExtent)
  useEffect(() => {
    extentRef.current = onExtent
  }, [onExtent])
  const reportExtent = useCallback((size: [number, number]) => { extentRef.current?.(size) }, [])
  const onReady = useCallback((graph: G6.Graph) => { placeNatural(graph, zoomRef.current, reportExtent) }, [reportExtent])
  useEffect(() => {
    if (zoomRef.current === zoom) { return }
    zoomRef.current = zoom
    const graph = liveGraph.current
    if (natural && graph) { placeNatural(graph, zoom, reportExtent) }
  }, [natural, reportExtent, zoom])

  // NATURAL: the box, observed. A new size is a canvas resize (no layout) and a new placement; the
  // first report — the size the graph was created at — resizes nothing and places what is drawn.
  useEffect(() => {
    const element = box.current
    if (!natural || !element || typeof ResizeObserver === 'undefined') {
      return undefined
    }
    let seen = ''
    const observer = new ResizeObserver(() => {
      const graph = liveGraph.current
      const size = `${element.clientWidth}×${element.clientHeight}`
      if (!graph || graph.destroyed || size === seen) {
        return
      }
      seen = size
      graph.resize()
      placeNatural(graph, zoomRef.current, reportExtent)
    })
    observer.observe(element)
    return () => observer.disconnect()
  }, [natural, reportExtent])

  // NATURAL: a graph at true size can be wider than its box, and its cards are DOM (G6's HTML layer,
  // over the <canvas> the edges are painted on). Focusing a card past the edge — Tab — makes the
  // browser SCROLL that layer's overflow:hidden container to reveal it: the cards moved, the edges
  // did not. So a scroll inside the box is taken back and made a pan, which moves both together and
  // leaves the focused card exactly where the browser put it.
  useEffect(() => {
    const element = box.current
    if (!natural || !element) {
      return undefined
    }
    const onScroll = (event: Event): void => {
      const layer = event.target
      if (!(layer instanceof HTMLElement) || layer === element || (!layer.scrollLeft && !layer.scrollTop)) {
        return
      }
      const offset: [number, number] = [-layer.scrollLeft, -layer.scrollTop]
      layer.scrollLeft = 0
      layer.scrollTop = 0
      const graph = liveGraph.current
      if (graph && !graph.destroyed) {
        graph.translateBy(offset, false).catch(() => undefined)
      }
    }
    // …and a card that takes focus is panned fully into view, on whichever side it sits — next frame,
    // once any scroll the focus caused has been taken back above.
    let frame = 0
    const onFocus = (event: FocusEvent): void => {
      const card = event.target
      if (!(card instanceof HTMLElement)) {
        return
      }
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const graph = liveGraph.current
        const offset = revealOffset(card.getBoundingClientRect(), element.getBoundingClientRect())
        if (graph && !graph.destroyed && (offset[0] || offset[1])) {
          graph.translateBy(offset, false).catch(() => undefined)
        }
      })
    }
    // Capture: a scroll event does not bubble.
    element.addEventListener('scroll', onScroll, true)
    element.addEventListener('focusin', onFocus)
    return () => {
      cancelAnimationFrame(frame)
      element.removeEventListener('scroll', onScroll, true)
      element.removeEventListener('focusin', onFocus)
    }
  }, [natural])

  useEffect(() => {
    const graph = liveGraph.current
    if (themed && graph && !graph.destroyed) {
      restyleEdges(graph, graphPalette(mode))
    }
  }, [mode, themed])

  if (!natural) {
    return <GraphCanvas onInit={onInit} options={options} />
  }
  // The box the canvas fills, observed for size (above). `height: inherit` passes the caller's height
  // on to Graphin's own container, which inherits its height the same way.
  return (
    <div ref={box} style={{ height: 'inherit', position: 'relative', ...(minWidth ? { minWidth } : {}) }}>
      <GraphCanvas onInit={onInit} onReady={onReady} options={options} />
    </div>
  )
}

export default DependencyGraph
