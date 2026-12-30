/**
 * A test double for `@ant-design/graphs`, for component suites that mount a DependencyGraph.
 *
 * WHY. jsdom has no canvas and this repo installs no canvas shim, so a real G6 graph cannot render
 * in a component test. What those tests need to see is not pixels but the CONTRACT: the options
 * handed to FlowGraph, how often they were handed over (every render is a re-layout in the real
 * thing), what each node card renders, that `node:click` reaches the caller, and what was done to
 * the live graph without a re-layout (`setEdge` + `draw`, `setElementState`). This double records
 * all of it, and redraws the cards in their new states the way G6 does — without a FlowGraph
 * render, which is what a re-layout is here. Where
 * nodes land is tested against the real layout class, in node, by
 * `pages/BlueprintBuilder/architectureGraph.layout.test.ts`.
 *
 * THE GRAPH'S LIFECYCLE IS THE LIBRARY'S, on purpose — a double that is kinder than the library
 * hides the library's defects. @antv/graphin creates the G6 graph in a MOUNT EFFECT, calls
 * `onInit(graph)` there, and destroys it in that effect's cleanup; @ant-design/graphs' BaseGraph
 * fills its forwarded ref at COMMIT, from a slot that effect has not filled yet — so the forwarded
 * ref is null after mount, and gets the graph only if FlowGraph renders again. All mirrored here.
 *
 * USE, in a `// @vitest-environment jsdom` suite:
 *   vi.mock('@ant-design/graphs', () => import('<relative>/components/DependencyGraph/flowGraphDouble'))
 *   vi.mock('@antv/g6-extension-react', () => ({ ReactNode: vi.fn() }))
 * and read `graphDouble` from this module (the mock and the test share one instance).
 */
import { forwardRef, useEffect, useImperativeHandle, useReducer, useRef, type ReactNode } from 'react'

/** A node or edge datum as FlowGraph is handed it. */
interface Datum { id: string; states?: string[] }

/** The FlowGraph props a suite reads back. No index signature: forwardRef's Omit would erase the named keys. */
interface Options {
  autoFit?: unknown
  behaviors?: unknown
  data?: { nodes?: Datum[]; edges?: unknown[] }
  edge?: unknown
  layout?: unknown
  node?: { style?: { component?: (datum: unknown) => ReactNode }; type?: string }
  onInit?: (graph: unknown) => void
  onReady?: (graph: unknown) => void
}

type Handler = (event: unknown) => void

/** What G6 would have been: its options, an event registry, and the no-re-layout repaint calls. */
export interface FakeGraph {
  destroyed: boolean
  destroy: () => void
  draw: () => Promise<void>
  /** An event sent to the graph, as G6's `graph.emit` — its listeners run, as they would for G's own. */
  emit: (event: string, payload: unknown) => void
  getOptions: () => Options
  on: (event: string, handler: Handler) => void
  setEdge: (edge: unknown) => void
  setElementState: (config: Record<string, string | string[]>, animation?: boolean) => Promise<void>
  // The viewport, as far as a true-size placement drives it: each call is logged in `viewport`.
  fitCenter: () => Promise<void>
  getCanvas: () => { getBounds: () => { max: number[]; min: number[] }; getLayers: () => Record<string, { getContextService: () => { getDomElement: () => HTMLCanvasElement } }> }
  getSize: () => [number, number]
  getViewportByCanvas: (point: number[]) => number[]
  resize: () => void
  translateBy: (offset: number[]) => Promise<void>
  zoomTo: (zoom: number) => Promise<void>
}

const handlers = new Map<string, Handler[]>()

/** The create-edge behaviour the last render was given, as G6 would call it. */
interface DrawBehavior {
  key?: string
  enable: (event: unknown) => boolean
  onCreate: (edge: { id: string; source: string; target: string }) => unknown
}

const drawBehavior = (options: Options): DrawBehavior => {
  const behaviors = (options.behaviors ?? []) as unknown[]
  const found = behaviors.find((behavior): behavior is DrawBehavior => typeof behavior === 'object' && behavior !== null && (behavior as { type?: string }).type === 'create-edge')
  if (!found) { throw new Error('no create-edge behaviour was given') }
  return found
}

const fire = (event: string, payload: unknown): void => {
  for (const handler of handlers.get(event) ?? []) { handler(payload) }
}

/** The states `setElementState` gave each element since the data was last replaced, as G6 holds them. */
const liveStates = new Map<string, string[]>()
/** The mounted card lists, redrawn when a state changes — G6 redraws the element, not the layout. */
const stateListeners = new Set<() => void>()

export const graphDouble = {
  /** The width of the laid-out elements' bounds, canvas px: what the real layout would report (300 unless a test sets it). */
  boundsWidth: 300,
  /** The canvas layers G6 would have made, each FOCUSABLE the way G6 leaves it (tabIndex 1). */
  canvases: [] as HTMLCanvasElement[],
  /** Fire G6's `node:click` for a node id, as a pointer click on its card would. */
  click: (id: string): void => {
    fire('node:click', { target: { id } })
  },
  /** A whole drag from one node onto another. */
  drawEdge: (from: string, to: string): void => {
    if (graphDouble.startEdge(from)) { graphDouble.dropEdge(from, to) }
  },
  /** A drag from a node that ends on the empty canvas. */
  drawEdgeToCanvas: (from: string): void => {
    if (graphDouble.startEdge(from)) { graphDouble.dropEdge(from, null) }
  },
  /** How many times `draw()` — a repaint without a layout — was called. */
  draws: 0,
  /**
   * End the drag: on a node (`enable`, then `onCreate` — G6 adds whatever it returns), or on the canvas
   * (`to` null: G6's cancel, which calls nothing). Then `pointerup`, as the gesture's last event.
   */
  dropEdge: (from: string, to: string | null): void => {
    const behavior = drawBehavior(graphDouble.last())
    if (to !== null && behavior.enable({ target: { id: to }, targetType: 'node', type: 'pointerup' })) {
      const created = behavior.onCreate({ id: `${from}-${to}`, source: from, target: to })
      if (created !== undefined) { throw new Error('create-edge would have added an edge to the graph data') }
    }
    fire('pointerup', { targetType: to === null ? 'canvas' : 'node' })
  },
  /** Every `setEdge()` argument, oldest first. */
  edgeUpdates: [] as unknown[],
  /** Fire any G6 event the component listens to, as G6 would. */
  emit: (event: string): void => {
    for (const handler of handlers.get(event) ?? []) { handler({}) }
  },
  /** Every event sent to the graph with `emit`, oldest first. */
  emitted: [] as string[],
  /** The live graph: created by the mount effect, null again once destroyed. */
  graph: null as FakeGraph | null,
  last: (): Options => {
    const last = graphDouble.renders[graphDouble.renders.length - 1]
    if (!last) { throw new Error('FlowGraph was never rendered') }
    return last
  },
  /** The props of every FlowGraph render, oldest first. One entry is one (re-)layout. */
  renders: [] as Options[],
  reset: (): void => {
    graphDouble.renders.length = 0
    graphDouble.edgeUpdates.length = 0
    graphDouble.emitted.length = 0
    graphDouble.stateUpdates.length = 0
    liveStates.clear()
    graphDouble.draws = 0
    graphDouble.graph = null
    graphDouble.viewport.length = 0
    graphDouble.boundsWidth = 300
    graphDouble.canvases.length = 0
    handlers.clear()
  },
  /**
   * Start dragging an edge from a node, as G6's create-edge does at `node:dragstart`: the behaviour's
   * `enable` is asked. Returns what it answered — false is a drag that draws nothing.
   */
  startEdge: (from: string): boolean => drawBehavior(graphDouble.last()).enable({ target: { id: from }, targetType: 'node', type: 'dragstart' }),
  /** Every `setElementState()` config, oldest first — a state change drawn without a layout. */
  stateUpdates: [] as Record<string, string | string[]>[],
  /** Every viewport call (`zoomTo 1`, `fitCenter`, `resize`, `translateBy x,y`), oldest first. */
  viewport: [] as string[],
}

const logged = (call: string): Promise<void> => {
  graphDouble.viewport.push(call)
  return Promise.resolve()
}

const createGraph = (options: () => Options): FakeGraph => {
  // A setEdge holds until the next options replace it — as Graphin's setOptions would.
  let override: { edge: unknown; over: Options } | null = null
  // Where the camera has moved the canvas's origin to, in the box (fitCenter, translateBy).
  let shift: [number, number] = [0, 0]
  let zoom = 1
  // G6 makes four canvas layers (main, background, label, transient) and leaves each focusable.
  graphDouble.canvases.splice(0, graphDouble.canvases.length, ...['main', 'background', 'label', 'transient'].map(() => {
    const element = document.createElement('canvas')
    element.tabIndex = 1
    return element
  }))
  const graph: FakeGraph = {
    destroy: () => {
      // G6 emits BEFORE_DESTROY while listeners are still attached, then removes them all.
      for (const handler of handlers.get('beforedestroy') ?? []) { handler({}) }
      handlers.clear()
      graph.destroyed = true
    },
    destroyed: false,
    draw: () => {
      graphDouble.draws += 1
      return Promise.resolve()
    },
    emit: (event, payload) => {
      graphDouble.emitted.push(event)
      fire(event, payload)
    },
    // A graph that fits its 800×360 box: placing it is a zoom and a centring, never a translate. fitCenter moves the
    // camera as G6's does, so the placement finds the drawing where G6 would have put it (`shift`).
    fitCenter: () => {
      shift = [(800 - graphDouble.boundsWidth * zoom) / 2, (360 - 100 * zoom) / 2]
      return logged('fitCenter')
    },
    getCanvas: () => ({
      getBounds: () => ({ max: [graphDouble.boundsWidth, 100, 0], min: [0, 0, 0] }),
      getLayers: () => Object.fromEntries(graphDouble.canvases.map((element, index) => [String(index), { getContextService: () => ({ getDomElement: () => element }) }])),
    }),
    getOptions: () => {
      const current = options()
      return override?.over === current ? { ...current, edge: override.edge } : current
    },
    getSize: () => [800, 360],
    getViewportByCanvas: ([x, y]) => [x * zoom + shift[0], y * zoom + shift[1]],
    on: (event, handler) => {
      handlers.set(event, [...(handlers.get(event) ?? []), handler])
    },
    resize: () => { graphDouble.viewport.push('resize') },
    setEdge: (edge) => {
      override = { edge, over: options() }
      graphDouble.edgeUpdates.push(edge)
    },
    setElementState: (config) => {
      graphDouble.stateUpdates.push(config)
      for (const [id, value] of Object.entries(config)) {
        liveStates.set(id, Array.isArray(value) ? value : [value])
      }
      stateListeners.forEach((redraw) => redraw())
      return Promise.resolve()
    },
    translateBy: (offset) => {
      shift = [shift[0] + offset[0], shift[1] + offset[1]]
      return logged(`translateBy ${offset.join(',')}`)
    },
    zoomTo: (next) => {
      zoom = next
      return logged(`zoomTo ${next}`)
    },
  }
  return graph
}

/**
 * The cards, apart from FlowGraph so a state change redraws them without a FlowGraph render. Each
 * is handed its datum with the states it has NOW — its data's own until `setElementState` says
 * otherwise, as G6 recomputes the element's style from the datum it holds.
 */
const Cards = ({ component, nodes }: { component?: (datum: unknown) => ReactNode; nodes: Datum[] }) => {
  const [, redraw] = useReducer((count: number) => count + 1, 0)
  useEffect(() => {
    stateListeners.add(redraw)
    return () => { stateListeners.delete(redraw) }
  }, [])
  return (
    <>
      {nodes.map((node) => {
        const states = liveStates.get(node.id) ?? node.states
        return <div data-node-id={node.id} key={node.id}>{component?.(states ? { ...node, states } : node)}</div>
      })}
    </>
  )
}

/** Renders each node card through the options' own `component`, so the card's DOM is queryable. */
export const FlowGraph = forwardRef<unknown, Options>((props, ref) => {
  graphDouble.renders.push(props)
  // As Graphin: new options (a re-render) replace the graph's options — setOptions + render — and
  // with them the data, so any state set on the old data is gone. So is any set on a graph that is
  // not this one: a fresh mount (a new key) is a new G6 graph, which starts from its data alone.
  const latest = useRef<Options | null>(null)
  if (latest.current !== props) { liveStates.clear() }
  latest.current = props
  // As BaseGraph: the forwarded ref is filled at commit from a slot the mount effect fills later.
  const slot = useRef<FakeGraph | null>(null)
  useImperativeHandle(ref, () => slot.current)
  // As Graphin's useGraph: create the graph and call onInit once, in a mount effect; destroy it
  // in the cleanup.
  const onInit = useRef(props.onInit)
  useEffect(() => {
    const graph = createGraph(() => latest.current ?? {})
    slot.current = graph
    graphDouble.graph = graph
    onInit.current?.(graph)
    return () => {
      graph.destroy()
      slot.current = null
      if (graphDouble.graph === graph) { graphDouble.graph = null }
    }
  }, [])
  // As useGraph: every options change is setOptions + render, then `onReady(graph)` once it is drawn.
  useEffect(() => {
    if (slot.current) { props.onReady?.(slot.current) }
  }, [props])
  return (
    <div data-testid='flow-graph'>
      <Cards component={props.node?.style?.component} nodes={props.data?.nodes ?? []} />
    </div>
  )
})
FlowGraph.displayName = 'FlowGraphDouble'

/** The extension bases baselineG6.ts subclasses, so its module loads; jsdom runs no layout and draws no edge. */
class BaseLayout {
  options: Record<string, unknown>
  constructor(_context?: unknown, options?: Record<string, unknown>) { this.options = options ?? {} }
}
class BaseEdge {
  protected getEndpoints(): [number[], number[]] { return [[0, 0], [0, 0]] }
}

export const G6 = { BaseEdge, BaseLayout, ExtensionCategory: { EDGE: 'edge', LAYOUT: 'layout', NODE: 'node' }, register: (): void => undefined }
