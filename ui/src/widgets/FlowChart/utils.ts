import type { FlowChartData } from './FlowChart'

/** G6 graph data derived from the domain resource list (nodes + parent→child edges). */
export const toGraphData = (data: FlowChartData): { nodes: { id: string; data: Record<string, unknown> }[]; edges: { source: string; target: string; data?: { inferred: boolean } }[] } => {
  if (!data || !Array.isArray(data)) {
    return { edges: [], nodes: [] }
  }

  try {
    const nodes = data.map((node) => ({ data: { ...node }, id: node.uid }))
    // A parent that is not in the data (deleted, or filtered out) has no node to start an arrow from: G6 throws on such an
    // edge and the whole chart was replaced by the library's error text (#1533). Its child is drawn, without the arrow.
    const present = new Set(nodes.map((node) => node.id))

    const edges = data.flatMap((node) =>
      (node.parentRefs ?? [])
        .filter((ref): ref is { inferred?: boolean; uid: string } => typeof ref?.uid === 'string' && present.has(ref.uid))
        // Only an inferred edge carries data: every other edge is the object it always was.
        .map((ref) => (ref.inferred === true ? { data: { inferred: true }, source: ref.uid, target: node.uid } : { source: ref.uid, target: node.uid }))
    )

    return { edges, nodes }
  } catch (error) {
    console.error('Error parsing data', error)
    return { edges: [], nodes: [] }
  }
}

/** Whether any edge of a resource graph is inferred (`parentRefs[].inferred`). */
export const hasInferredEdge = (edges: readonly { data?: { inferred: boolean } }[]): boolean => edges.some((edge) => edge.data?.inferred === true)

/** The resource variant's edge look: dashed when inferred. A module constant, as DependencyGraph requires of an appearance. */
export const inferredEdgeAppearance = (edge: { data?: { inferred?: boolean } }): { dashed: boolean } => ({ dashed: edge.data?.inferred === true })
