/**
 * A chart architecture → the nodes and edges the dependency graph draws. Pure.
 *
 * DIRECTION. An edge runs from the DEPENDENCY to the DEPENDENT (`dependsOn: [{ ref: repo }]` on
 * `localresources` draws repo → localresources). With the graph's left-to-right layout the machine
 * then reads the way it runs: S1 on the left, each later state one column to the right. It is
 * FlowChart's parent → child convention, so the two graphs agree about what an arrow means.
 *
 * COLUMNS ARE LEVELS, BY CONSTRUCTION. dagre does not rank a node by its distance from the roots:
 * a root whose only dependent is two levels deep lands in column 1. So every edge carries
 * `minlen = level(dependent) − level(dependency)`, which makes the derived levels the one ranking
 * with every edge at its minimum length — the ranking dagre's network-simplex settles on. Pinned
 * against the real layout in architectureGraph.layout.test.ts.
 *
 * WHAT G6 WOULD THROW ON, REFUSED HERE. G6's data store throws on a duplicate node id, a duplicate
 * edge id and an edge to a missing node; its error boundary then replaces the whole canvas. So:
 * one node per id (first wins), every edge has an explicit id — `<dependent>:dependsOn[<i>]` —
 * because G6's default `${source}-${target}` collides for hyphenated ids, and edges to unknown ids,
 * self-edges and repeats of a pair are dropped. Each drop is reported with the descriptor path it
 * came from, so the canvas can say what it did not draw instead of silently drawing less.
 */
import type { GraphEdge, GraphNode } from '../../components/DependencyGraph'
import { t } from '../../i18n'

import { levelOf, type ChartArchitecture, type DeriveResult, type ResourceNode } from './architecture'

export interface ArchitectureNodeData {
  resource: ResourceNode
  /** The derived level, or null for an orthogonal node or while the graph has a cycle. */
  level: number | null
  /** A `lifecycle` node (shim, descriptor): outside the sequence, in no state. */
  orthogonal: boolean
  /** A member of the cycle `deriveStates` refused. */
  inCycle: boolean
}

export interface ArchitectureEdgeData {
  /** true: the dependent waits for the dependency's readiness; false: only for it to exist. */
  ready: boolean
  /** Over a `forEach` dependency: every instance must satisfy the edge. */
  all: boolean
  /** The edge applies only when this Values path is truthy. */
  when?: string
  /** The columns the edge spans: the level difference, never below 1. */
  minlen: number
  /** Where the edge was declared, e.g. `resources[2].dependsOn[0]`. */
  path: string
}

export type ArchitectureGraphNode = GraphNode<ArchitectureNodeData>
export type ArchitectureGraphEdge = GraphEdge<ArchitectureEdgeData> & { id: string; data: ArchitectureEdgeData }

export interface DroppedElement {
  path: string
  reason: string
}

export interface ArchitectureGraph {
  nodes: ArchitectureGraphNode[]
  edges: ArchitectureGraphEdge[]
  dropped: DroppedElement[]
}

/** The explicit, unique id of the `index`-th dependsOn entry of `dependent`. */
export const dependencyEdgeId = (dependent: string, index: number): string => `${dependent}:dependsOn[${index}]`

export const toArchitectureGraph = (arch: ChartArchitecture, derived: DeriveResult): ArchitectureGraph => {
  const levels: Record<string, number> = derived.ok ? derived.levels : {}
  const cycle = new Set(derived.ok ? [] : derived.cycle)
  // Own keys only (`levelOf`): a node named `constructor` outside the sequence has no level, not
  // Object's constructor. null, not undefined: the node datum says "no level" explicitly.
  const levelIn = (id: string): number | null => levelOf(levels, id) ?? null

  const nodes: ArchitectureGraphNode[] = []
  const dropped: DroppedElement[] = []
  const seen = new Set<string>()
  const drawn: { resource: ResourceNode; index: number }[] = []
  arch.resources.forEach((resource, index) => {
    if (seen.has(resource.id)) {
      dropped.push({ path: `resources[${index}]`, reason: t('app.blueprint.descriptor.duplicate-drawn', { id: resource.id }) })
      return
    }
    seen.add(resource.id)
    drawn.push({ index, resource })
    nodes.push({
      data: { inCycle: cycle.has(resource.id), level: levelIn(resource.id), orthogonal: !!resource.lifecycle, resource },
      id: resource.id,
    })
  })

  const edges: ArchitectureGraphEdge[] = []
  // Keyed by the PAIR as a tuple, not a joined string: `a-b` + `c` and `a` + `b-c` are different pairs.
  const pairs = new Set<string>()
  for (const { index, resource } of drawn) {
    for (const [depIndex, dep] of (resource.dependsOn ?? []).entries()) {
      const path = `resources[${index}].dependsOn[${depIndex}]`
      const pair = JSON.stringify([dep.ref, resource.id])
      if (!seen.has(dep.ref)) {
        dropped.push({ path, reason: t('app.blueprint.descriptor.not-a-resource', { ref: dep.ref }) })
      } else if (dep.ref === resource.id) {
        dropped.push({ path, reason: t('app.blueprint.descriptor.self-dependency') })
      } else if (pairs.has(pair)) {
        dropped.push({ path, reason: t('app.blueprint.descriptor.already-depends', { id: resource.id, ref: dep.ref }) })
      } else {
        pairs.add(pair)
        const from = levelIn(dep.ref)
        const to = levelIn(resource.id)
        const data: ArchitectureEdgeData = {
          all: !!dep.all,
          minlen: from !== null && to !== null ? Math.max(1, to - from) : 1,
          path,
          ready: !!dep.ready,
        }
        if (dep.when) { data.when = dep.when }
        edges.push({ data, id: dependencyEdgeId(resource.id, depIndex), source: dep.ref, target: resource.id })
      }
    }
  }
  return { dropped, edges, nodes }
}

/**
 * The nodes in the order a person READS the picture: column by column, left to right — and within a
 * column, as the descriptor lists them (a stable sort).
 *
 * WHY IT MATTERS. Each card is a DOM button in G6's own layer, placed in data order, so the data
 * order IS the keyboard's Tab order (WCAG 2.4.3). In descriptor order — builder-publish lists its
 * resources alphabetically — focus went middle, far right, back, then far left.
 *
 * A node's column is its level. A node with none sits where dagre puts it: one column past the
 * deepest thing it depends on, or the first column when it depends on nothing — which is where a
 * shim lands. Inside a cycle there are no levels; the walk stops at a node already on its path.
 */
export const inReadingOrder = (graph: ArchitectureGraph): ArchitectureGraphNode[] => {
  const dependencies = new Map<string, string[]>()
  for (const edge of graph.edges) {
    dependencies.set(edge.target, [...(dependencies.get(edge.target) ?? []), edge.source])
  }
  const byId = new Map(graph.nodes.map((node) => [node.id, node]))
  const columns = new Map<string, number>()
  const columnOf = (id: string, path: ReadonlySet<string>): number => {
    const known = columns.get(id)
    if (known !== undefined) {
      return known
    }
    const level = byId.get(id)?.data.level
    let column = 0
    if (typeof level === 'number') {
      column = level
    } else if (!path.has(id)) {
      const onPath = new Set(path).add(id)
      column = Math.max(-1, ...(dependencies.get(id) ?? []).map((dep) => columnOf(dep, onPath))) + 1
    }
    columns.set(id, column)
    return column
  }
  return [...graph.nodes].sort((left, right) => columnOf(left.id, new Set()) - columnOf(right.id, new Set()))
}
