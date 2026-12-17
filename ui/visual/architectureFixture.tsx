import { useCallback } from 'react'

import DependencyGraph from '../src/components/DependencyGraph'
import { V1B } from '../src/widgets/FlowChart/__fixtures__/architecture'
import ArchitectureStateNode from '../src/widgets/FlowChart/ArchitectureStateNode'
import { architectureEdgeAppearance, architectureGraphSize, architectureNodeSize, toArchitectureGraphData } from '../src/widgets/FlowChart/architectureVariant'
import FlowChart, { type FlowChartNodeData, type FlowChartWidgetData } from '../src/widgets/FlowChart/FlowChart'
import { useArchitectureCardHeight } from '../src/widgets/FlowChart/useArchitectureCardHeight'

import { type Fixtures, params } from './harness'

/**
 * `?fixture=architecture&box=1179[&density=regular]`: the architecture FlowChart drawing
 * builder-publish's four-rank chain (V1B, 1360px at true size) in a box `box` px wide, as the
 * composition page gives it. architectureFit.spec.ts checks every card lands inside the box.
 */
const architectureBox = Number(params.get('box') ?? 0) || 1179
const architectureDensity = params.get('density') ?? undefined
const architecture = () => (
  <div data-testid='architecture-host' style={{ width: architectureBox }}>
    <FlowChart
      resourcesRefs={{ items: [] }}
      uid='fixture-architecture'
      widgetData={{ data: V1B, density: architectureDensity, variant: 'architecture' } as FlowChartWidgetData}
    />
  </div>
)
/**
 * `?fixture=architecture-names&box=1179`: the composition Topology as portal#427 sends it — one node
 * per resource, each with its full name, never grouped: builder-publish's Repository, its Repo, eight
 * LocalResources and the PullRequest that depends on all of them, eleven nodes. architectureNames.spec.ts
 * checks every name is shown in full and no two cards overlap.
 */
const NAMES_PREFIX = 'publish-bp-v2-20261002-1'
const NAMES_FILES = Array.from({ length: 8 }, (_, index) => `${NAMES_PREFIX}-${String(index).padStart(3, '0')}`)
const NAMES_DATA: FlowChartNodeData[] = [
  { detail: 'default_branch · main', kind: 'Repository', name: `${NAMES_PREFIX}-repo`, parentRefs: [], state: 'done', uid: 'repo' },
  { detail: 'targetCommitId · 0 of 1', kind: 'Repo', name: `${NAMES_PREFIX}-source`, parentRefs: [{ uid: 'repo' }], state: 'waiting', uid: 'source' },
  ...NAMES_FILES.map((name): FlowChartNodeData => ({
    detail: 'waits for Repository, Repo', kind: 'LocalResource', name, parentRefs: [{ uid: 'repo' }, { uid: 'source' }], state: 'withheld', uid: name,
  })),
  { detail: 'waits for all 8 LocalResource', kind: 'PullRequest', name: `${NAMES_PREFIX}-pr`, parentRefs: NAMES_FILES.map((uid) => ({ uid })), state: 'withheld', uid: 'pr' },
]
const architectureNames = () => (
  <div data-testid='architecture-host' style={{ width: architectureBox }}>
    <FlowChart
      resourcesRefs={{ items: [] }}
      uid='fixture-architecture-names'
      widgetData={{ data: NAMES_DATA, density: architectureDensity, variant: 'architecture' } as FlowChartWidgetData}
    />
  </div>
)
/**
 * `?fixture=graph-zoom&zoom=0.8`: the same chain straight through DependencyGraph at a zoom under 1,
 * the path FlowChart takes when its type floor lets it scale (today's card never does). It proves
 * the zoom is G6's camera — the cards and the edges shrink together — not a size on paper.
 */
const graphZoom = Number(params.get('zoom') ?? 1)
const zoomGraph = toArchitectureGraphData(V1B)
/**
 * The regular card at the height FlowChart draws it — the tallest card's, measured by the same hook —
 * and the box it reserves for it, so a fixture that bypasses FlowChart draws what it draws.
 */
const useFlowChartCard = (nodes: typeof zoomGraph.nodes) => {
  const { height, measured, probe } = useArchitectureCardHeight(nodes)
  const renderNode = useCallback(({ data }: { data: FlowChartNodeData }) => <ArchitectureStateNode data={data} height={height} />, [height])
  return { measured, nodeSize: architectureNodeSize('regular', height), probe, renderNode }
}
const GraphZoomFixture = () => {
  const { measured, nodeSize, probe, renderNode } = useFlowChartCard(zoomGraph.nodes)
  return (
    <div data-testid='architecture-host' style={{ height: 360, position: 'relative', width: 1179 }}>
      {probe}
      {measured
        ? (
          <DependencyGraph
            edges={zoomGraph.edges}
            fit='natural'
            nodeSize={nodeSize}
            nodes={zoomGraph.nodes}
            renderNode={renderNode}
            zoom={graphZoom}
          />
        )
        : null}
    </div>
  )
}
/**
 * `?fixture=architecture-cards`: the architecture card at both densities with the longest values a
 * chart realistically hands it — a forEach kind (`LocalResource ×8`), a 63-character name, a long
 * detail line, and each exception label — so architectureCardText.spec.ts can check, at the 12px
 * type floor, that no line runs out of its card and only the name wraps. Each card is in a
 * `data-case` wrapper, and is drawn as tall as its lines need (no `height`: no graph reserves one).
 */
const LONG_NAME = 'publish-pod-sizing-v1b-localresource-configmap-overrides-000009'
type CardCase = { case: string; data: FlowChartNodeData }
const CARD_CASES: CardCase[] = [
  { case: 'forEach', data: { detail: 'waits for Repository, Repo', kind: 'LocalResource ×8', name: 'publish-pod-sizing-v1b-000 … 007', parentRefs: [], state: 'withheld', uid: 'c1' } },
  { case: 'long-name', data: { detail: 'default_branch · main', kind: 'Repository', name: LONG_NAME, parentRefs: [], state: 'done', uid: 'c2' } },
  ...(['NotSynced', 'NotReady'] as const).map((label): CardCase => ({
    case: `forEach-${label}`,
    data: {
      detail: 'waits for all 10 LocalResource',
      exception: { label, message: 'cannot determine creation result', reason: 'ReconcileError' },
      kind: 'LocalResource ×8',
      name: LONG_NAME,
      parentRefs: [],
      state: 'waiting',
      uid: `c-${label}`,
    },
  })),
  { case: 'exception', data: { detail: 'targetCommitId · 0 of 1', exception: { label: 'NotSynced', reason: 'ReconcileError' }, kind: 'Repo', name: 'publish-pod-sizing-v1b-source', parentRefs: [], state: 'waiting', uid: 'c5' } },
]
const architectureCards = () => (
  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16 }}>
    {(['regular', 'compact'] as const).flatMap((density) => CARD_CASES.map(({ case: name, data }) => (
      <div data-case={`${density}/${name}`} data-density-case={density} key={`${density}/${name}`}>
        <ArchitectureStateNode data={data} density={density} />
      </div>
    )))}
  </div>
)
/**
 * `?fixture=architecture-graph`: the same chain through DependencyGraph with exactly the props the
 * architecture FlowChart gives it in a box wide enough for the design (the baseline arrangement, the
 * regular card, C19's gaps — 4 × 240 + 3 × 160 = 1440px — and its own height) — and the G6 graph handed to the page as
 * `window.__architectureGraph`, because the edges are painted on a canvas: architectureBaseline.spec.ts
 * reads the positions G6 holds and samples each drawn edge path through it.
 */
const baselineGraph = toArchitectureGraphData(V1B)
const exposeGraph = (graph: unknown) => { (window as unknown as { __architectureGraph?: unknown }).__architectureGraph = graph ?? undefined }
const ArchitectureGraphFixture = () => {
  const { measured, nodeSize, probe, renderNode } = useFlowChartCard(baselineGraph.nodes)
  const baselineHeight = architectureGraphSize(baselineGraph.nodes, baselineGraph.edges, {
    direction: 'LR', nodeSize, spacing: { nodesep: 32, ranksep: 160 },
  })[1] + 32
  return (
    <div data-testid='architecture-host' style={{ height: baselineHeight, position: 'relative', width: 1600 }}>
      {probe}
      {measured
        ? (
          <DependencyGraph
            arrangement='baseline'
            edgeAppearance={architectureEdgeAppearance}
            edges={baselineGraph.edges}
            fit='natural'
            graphRef={exposeGraph}
            nodeSize={nodeSize}
            nodes={baselineGraph.nodes}
            renderNode={renderNode}
          />
        )
        : null}
    </div>
  )
}

export const fixtures: Fixtures = {
  architecture,
  'architecture-cards': architectureCards,
  'architecture-graph': () => <ArchitectureGraphFixture />,
  'architecture-names': architectureNames,
  'graph-zoom': () => <GraphZoomFixture />,
}
