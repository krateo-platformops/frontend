/**
 * The blueprint's topology file — `templates/krateo-topology.yaml`, generated from the chart
 * architecture (templates/architecture.yaml). Pure.
 *
 * WHAT IT IS. A ConfigMap labelled `krateo.io/topology: "true"` whose data key `topology.json` holds
 * `{nodes: [{id, label}], edges: [{from, to, relation}]}`, rendered with the composition. The
 * composition page draws a graph from it, and draws none when a chart ships none. Each node's
 * resource template carries the annotation `krateo.io/topology-node: <id>`, which is how a rendered
 * object is bound to its node. The format is the charts repository's PUBLISHING rule 23 and is what the
 * publish check tests: unique non-empty ids, every edge end a declared id, `topology.json` a STRING
 * (hence `| quote`), at most one labelled ConfigMap in a render.
 *
 * A node that ranges (forEach) is ONE node for all its items: the annotation sits inside the range, so every item
 * carries the same id, and the portal draws the node once with the state of all of them (graphOf takes every
 * object that carries an id as that node's members). Rule 23 has one id per node, never one per item.
 *
 * THE NAME carries the release name, so two compositions of one blueprint in a namespace never share
 * (and fight over) one ConfigMap; Helm limits a release name to 53 characters, so the name stays far under
 * Kubernetes' 253.
 *
 * WHAT THE BUILDER KNOWS. Everything the file says comes from the descriptor: a node per resource,
 * an edge per `dependsOn`, drawn from the DEPENDENT to what it depends on (rule 23's example is
 * "app dependsOn db"; the builder's canvas draws the other way, dependency to dependent, because
 * it reads left to right as the machine runs). The relation is always `dependsOn`: `ready` and `all`
 * stay in the descriptor, which is their home. A node's own `when` and an edge's own `when` are
 * compiled into the file the way the graph block compiles them, so a node the values switch off, and
 * every edge touching it, is not declared (an edge to an undeclared id would fail the publish).
 *
 * WHAT IT DOES NOT GUESS. A node is declared only when its template is in the chart AND carries the
 * annotation: a node the builder placed carries it from the start; a template the author wrote is
 * never changed silently, so that node is LEFT OUT, named, with the one line the author can add. A
 * node left out in the middle of a chain (a → b → c, b left out) leaves a gap, never an invented edge
 * a → c. A lifecycle node (a shim, the descriptor) is outside the sequence and is declared only when
 * its template carries the annotation. With no descriptor, an unreadable one, or a cycle, nothing is
 * written, as for the graph block.
 *
 * OWNED, LIKE THE GRAPH BLOCK. A file that carries the `krateo:topology begin` marker is the
 * builder's and is regenerated on every write to the held chart (blueprintDraft's
 * regenerateArchitecture). A file at that path WITHOUT the marker is the author's: it is never
 * overwritten, and the plan says so.
 */
import { deriveStates, parseArchitecture, unwrapFromConfigMapTemplate, ARCHITECTURE_TEMPLATE_PATH, type ChartArchitecture, type ResourceNode } from './architecture'
import { valuesTruthy } from './graphCompile'

export const TOPOLOGY_TEMPLATE_PATH = 'templates/krateo-topology.yaml'

/** The annotation that binds a rendered object to its node. */
export const TOPOLOGY_ANNOTATION = 'krateo.io/topology-node'

/** The first line of a generated file — the marker that says the builder owns it. */
export const TOPOLOGY_BEGIN = '{{- /* krateo:topology begin — generated from templates/architecture.yaml; edit the descriptor, not this file. */}}'

const VALUES = '$v'

/** Why a node is not in the file. */
export type LeftOutWhy = 'no-template' | 'not-annotated'

export interface LeftOut {
  id: string
  template: string
  why: LeftOutWhy
}

export interface TopologyPlan {
  /**
   * `generated`: the file is (or would be) the builder's. `hand-written`: a file the author wrote sits
   * at the path and is left alone. `none`: nothing to write — no descriptor, or nothing bound.
   */
  status: 'generated' | 'hand-written' | 'none'
  /** The file's text, or null when none is written. */
  text: string | null
  /** The ids declared, in descriptor order. */
  declared: string[]
  /** The nodes the file cannot declare, and why. */
  leftOut: LeftOut[]
  /** Left-out nodes that sit between two declared ones: the chain has a gap there, no edge is invented across it. */
  gaps: string[]
}

const escapeRegExp = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** Whether a template carries the annotation for `id`: the key, then the id, bare or quoted. */
export const carriesAnnotation = (template: string, id: string): boolean =>
  new RegExp(`${escapeRegExp(TOPOLOGY_ANNOTATION)}:[ \\t]*["']?${escapeRegExp(id)}["']?[ \\t]*(?:#.*)?(?:\\r?\\n|$)`).test(template)

/** The one line an author adds to bind a hand-written template to its node. */
export const annotationLine = (id: string): string => `${TOPOLOGY_ANNOTATION}: ${id}`

const lit = (value: string): string => JSON.stringify(value)

const present = (node: ResourceNode): string | null => (node.when ? valuesTruthy(node.when, VALUES) : null)

const nodeLines = (node: ResourceNode): string[] => {
  const dict = `(dict "id" ${lit(node.id)} "label" ${lit(node.kind)})`
  const body = [`{{- $nodes = append $nodes ${dict} }}`, `{{- $_ := set $has ${lit(node.id)} true }}`]
  const condition = present(node)
  return condition === null ? body : [`{{- if ${condition} }}`, ...body, '{{- end }}']
}

const edgeLines = (dependent: ResourceNode, ref: string, when: string | undefined): string[] => {
  const both = `hasKey $has ${lit(dependent.id)}`
  const dependency = `hasKey $has ${lit(ref)}`
  const condition = when ? `and (${both}) (${dependency}) (${valuesTruthy(when, VALUES)})` : `and (${both}) (${dependency})`
  return [
    `{{- if ${condition} }}`,
    `{{- $edges = append $edges (dict "from" ${lit(dependent.id)} "to" ${lit(ref)} "relation" "dependsOn") }}`,
    '{{- end }}',
  ]
}

const fileText = (declared: ResourceNode[]): string => {
  const ids = new Set(declared.map((node) => node.id))
  const lines = [
    TOPOLOGY_BEGIN,
    `{{- ${VALUES} := .Values.AsMap }}`,
    '{{- $nodes := list }}',
    '{{- $edges := list }}',
    '{{- $has := dict }}',
  ]
  for (const node of declared) { lines.push(...nodeLines(node)) }
  for (const node of declared) {
    for (const dep of node.dependsOn ?? []) {
      if (ids.has(dep.ref)) { lines.push(...edgeLines(node, dep.ref, dep.when)) }
    }
  }
  lines.push(
    'apiVersion: v1',
    'kind: ConfigMap',
    'metadata:',
    '  name: {{ printf "%s-topology" .Release.Name }}',
    '  namespace: {{ .Release.Namespace }}',
    '  labels:',
    '    krateo.io/topology: "true"',
    'data:',
    '  topology.json: {{ dict "nodes" $nodes "edges" $edges | toJson | quote }}',
    '',
  )
  return lines.join('\n')
}

const NOTHING: TopologyPlan = { declared: [], gaps: [], leftOut: [], status: 'none', text: null }

const readArchitecture = (files: Readonly<Record<string, string>>): ChartArchitecture | null => {
  const template = files[ARCHITECTURE_TEMPLATE_PATH]
  if (template === undefined) { return null }
  try {
    const descriptor = unwrapFromConfigMapTemplate(template)
    const parsed = descriptor === null ? null : parseArchitecture(descriptor)
    if (!parsed?.ok) { return null }
    return deriveStates(parsed.architecture).ok ? parsed.architecture : null
  } catch {
    return null
  }
}

/** What the file would say for this chart, and what it cannot say. Never throws. */
export const planTopology = (files: Readonly<Record<string, string>>): TopologyPlan => {
  const arch = readArchitecture(files)
  if (arch === null) { return NOTHING }
  const declared: ResourceNode[] = []
  const leftOut: LeftOut[] = []
  for (const node of arch.resources) {
    const template = files[node.template]
    if (template === undefined) {
      if (!node.lifecycle) { leftOut.push({ id: node.id, template: node.template, why: 'no-template' }) }
    } else if (carriesAnnotation(template, node.id)) {
      declared.push(node)
    } else if (!node.lifecycle) {
      leftOut.push({ id: node.id, template: node.template, why: 'not-annotated' })
    }
  }
  const kept = new Set(declared.map((node) => node.id))
  const gaps = leftOut.map((each) => each.id).filter((id) => {
    const node = arch.resources.find((each) => each.id === id)
    const dependsOnKept = (node?.dependsOn ?? []).some((dep) => kept.has(dep.ref))
    const keptDependsOn = arch.resources.some((other) => kept.has(other.id) && (other.dependsOn ?? []).some((dep) => dep.ref === id))
    return dependsOnKept && keptDependsOn
  })
  const held = files[TOPOLOGY_TEMPLATE_PATH]
  if (held !== undefined && !held.includes(TOPOLOGY_BEGIN)) {
    return { declared: [], gaps, leftOut, status: 'hand-written', text: null }
  }
  if (declared.length === 0) { return { declared: [], gaps, leftOut, status: 'none', text: null } }
  return { declared: declared.map((node) => node.id), gaps, leftOut, status: 'generated', text: fileText(declared) }
}

/**
 * The held chart with its topology file regenerated, removed when nothing is bound any more, and left
 * alone when the author wrote it. The same object comes back when nothing changed. Never throws: it
 * runs inside the draft store's write.
 */
export const regenerateTopology = (files: Record<string, string>): Record<string, string> => {
  try {
    const plan = planTopology(files)
    const held = files[TOPOLOGY_TEMPLATE_PATH]
    if (plan.status === 'hand-written') { return files }
    if (plan.status === 'none') {
      // Only the builder's own file goes: one that no longer has anything to say. With no readable
      // descriptor the file stays, as the graph block does (the lint names that, a guess would hide it).
      if (held === undefined || !held.includes(TOPOLOGY_BEGIN) || readArchitecture(files) === null) { return files }
      return Object.fromEntries(Object.entries(files).filter(([path]) => path !== TOPOLOGY_TEMPLATE_PATH))
    }
    return held === plan.text ? files : { ...files, [TOPOLOGY_TEMPLATE_PATH]: plan.text ?? '' }
  } catch {
    return files
  }
}
