import { describe, expect, it } from 'vitest'

import { regenerateArchitecture } from '../../components/Agentiko/blueprintDraft'

import { ARCHITECTURE_TEMPLATE_PATH, serializeArchitecture, wrapAsConfigMapTemplate, type ChartArchitecture, type ResourceNode } from './architecture'
import { placedTemplate } from './templateGen'
import { annotationLine, carriesAnnotation, planTopology, regenerateTopology, TOPOLOGY_ANNOTATION, TOPOLOGY_BEGIN, TOPOLOGY_TEMPLATE_PATH } from './topology'

const node = (id: string, extra: Partial<ResourceNode> = {}): ResourceNode => ({
  apiVersion: 'v1', class: 'native', id, kind: 'ConfigMap', name: `printf "%s-${id}" .Release.Name`, template: `templates/${id}.yaml`, ...extra,
})

const chartOf = (resources: ResourceNode[], annotated: string[], extra: Record<string, string> = {}): Record<string, string> => {
  const arch: ChartArchitecture = { apiVersion: 'architecture.krateo.io/v1alpha1', chart: 'demo', kind: 'ChartArchitecture', resources }
  const files: Record<string, string> = { [ARCHITECTURE_TEMPLATE_PATH]: wrapAsConfigMapTemplate(serializeArchitecture(arch), 'demo'), ...extra }
  for (const each of resources) {
    files[each.template] = annotated.includes(each.id)
      ? `apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: x\n  annotations:\n    ${annotationLine(each.id)}\n`
      : 'apiVersion: v1\nkind: ConfigMap\nmetadata:\n  name: x\n'
  }
  return files
}

const chain = [node('c'), node('b', { dependsOn: [{ ref: 'c' }] }), node('a', { dependsOn: [{ ready: true, ref: 'b' }] })]

describe('the topology file: what it declares', () => {
  it('declares every annotated node and an edge from the dependent to what it depends on, relation dependsOn', () => {
    const plan = planTopology(chartOf(chain, ['a', 'b', 'c']))
    expect(plan.status).toBe('generated')
    expect(plan.declared).toEqual(['c', 'b', 'a'])
    expect(plan.leftOut).toEqual([])
    expect(plan.text).toContain('(dict "from" "a" "to" "b" "relation" "dependsOn")')
    expect(plan.text).toContain('(dict "from" "b" "to" "c" "relation" "dependsOn")')
    // CONTROL: the canvas direction (dependency to dependent) is not what the file says.
    expect(plan.text).not.toContain('(dict "from" "b" "to" "a"')
    expect(plan.text).not.toContain('(dict "from" "c" "to" "b"')
  })

  it('is the ConfigMap the portal reads: the label, one string key through toJson and quote, the marker first', () => {
    const text = planTopology(chartOf(chain, ['a', 'b', 'c'])).text ?? ''
    expect(text.split('\n')[0]).toBe(TOPOLOGY_BEGIN)
    expect(text).toContain('krateo.io/topology: "true"')
    expect(text).toContain('topology.json: {{ dict "nodes" $nodes "edges" $edges | toJson | quote }}')
    expect(text.match(/^kind: ConfigMap$/gm)).toHaveLength(1)
  })

  it('keeps ready and all out of the file: the relation is dependsOn, the descriptor holds the rest', () => {
    const text = planTopology(chartOf([node('db'), node('app', { dependsOn: [{ all: true, ready: true, ref: 'db' }] })], ['db', 'app'])).text ?? ''
    expect(text).not.toMatch(/"ready"|"all"/)
  })

  it('compiles a node\'s own when and an edge\'s own when, so an absent node never has an edge', () => {
    const text = planTopology(chartOf([node('db', { when: '.Values.db.enabled' }), node('app', { dependsOn: [{ ref: 'db', when: '.Values.link' }] })], ['db', 'app'])).text ?? ''
    expect(text).toContain('{{- if not (empty (dig "db" "enabled" "" $v)) }}')
    expect(text).toContain('{{- if and (hasKey $has "app") (hasKey $has "db") (not (empty (dig "link" "" $v))) }}')
    // CONTROL: an edge with no when still requires both ends to be declared in this render.
    const plain = planTopology(chartOf([node('db'), node('app', { dependsOn: [{ ref: 'db' }] })], ['db', 'app'])).text ?? ''
    expect(plain).toContain('{{- if and (hasKey $has "app") (hasKey $has "db") }}')
  })
})

describe('the topology file: its name', () => {
  const nameOf = (release: string): string => {
    const line = (planTopology(chartOf(chain, ['a', 'b', 'c'])).text ?? '').split('\n').find((each) => each.startsWith('  name:')) ?? ''
    // The one expression the line holds, evaluated for a release name: printf "%s-topology" .Release.Name.
    expect(line).toBe('  name: {{ printf "%s-topology" .Release.Name }}')
    return `${release}-topology`
  }

  it('is made of the release name: two releases of one blueprint get two names, each within Kubernetes\' 253 characters', () => {
    const [one, two] = [nameOf('shop-a'), nameOf('shop-b')]
    expect(one).not.toBe(two)
    // Helm refuses a release name over 53 characters, the longest the name can be.
    expect(nameOf('r'.repeat(53)).length).toBeLessThanOrEqual(253)
  })
})

describe('the topology file: what it does not guess', () => {
  it('leaves out a template the author wrote without the annotation, and names it', () => {
    const plan = planTopology(chartOf(chain, ['a', 'c']))
    expect(plan.declared).toEqual(['c', 'a'])
    expect(plan.leftOut).toEqual([{ id: 'b', template: 'templates/b.yaml', why: 'not-annotated' }])
  })

  it('invents no edge across a node left out in the middle of a chain, and says there is a gap', () => {
    const plan = planTopology(chartOf(chain, ['a', 'c']))
    expect(plan.gaps).toEqual(['b'])
    expect(plan.text).not.toContain('"from" "a" "to" "c"')
    expect(plan.text).not.toContain('"relation"')
    // CONTROL: a node left out at the END of a chain is not a gap (nothing sits beyond it).
    expect(planTopology(chartOf(chain, ['b', 'c'])).gaps).toEqual([])
  })

  it('counts a node once the author adds the one line, in a hand-written template', () => {
    const files = chartOf(chain, ['a', 'c'])
    files['templates/b.yaml'] = `${files['templates/b.yaml']}  annotations:\n    ${annotationLine('b')}\n`
    expect(planTopology(files).leftOut).toEqual([])
  })

  it('does not take another id\'s annotation for this one', () => {
    expect(carriesAnnotation(`    ${TOPOLOGY_ANNOTATION}: db-2\n`, 'db')).toBe(false)
    expect(carriesAnnotation(`    ${TOPOLOGY_ANNOTATION}: "db"\n`, 'db')).toBe(true)
    expect(carriesAnnotation(`    ${TOPOLOGY_ANNOTATION}: db`, 'db')).toBe(true)
  })

  it('leaves out a node whose template the chart does not hold', () => {
    const files = chartOf(chain, ['a', 'b', 'c'])
    delete files['templates/c.yaml']
    expect(planTopology(files).leftOut).toEqual([{ id: 'c', template: 'templates/c.yaml', why: 'no-template' }])
  })

  it('declares a lifecycle node only when it carries the annotation, and never reports one that does not', () => {
    const shim = node('shim', { lifecycle: 'shim' })
    expect(planTopology(chartOf([node('db'), shim], ['db'])).leftOut).toEqual([])
    expect(planTopology(chartOf([node('db'), shim], ['db', 'shim'])).declared).toEqual(['db', 'shim'])
  })

  it('writes nothing without a descriptor, and nothing when no node is bound', () => {
    expect(planTopology({ 'templates/x.yaml': 'kind: ConfigMap\n' }).status).toBe('none')
    const unbound = planTopology(chartOf(chain, []))
    expect(unbound.status).toBe('none')
    expect(unbound.leftOut).toHaveLength(3)
  })
})

describe('the topology file: who owns it', () => {
  it('regenerates a file it generated, and returns the same object when nothing changed', () => {
    const files = chartOf(chain, ['a', 'b', 'c'])
    const once = regenerateTopology(files)
    expect(once[TOPOLOGY_TEMPLATE_PATH]).toBe(planTopology(files).text)
    expect(regenerateTopology(once)).toBe(once)
  })

  it('never overwrites a file the author wrote (no marker), and says so', () => {
    const files = chartOf(chain, ['a', 'b', 'c'], { [TOPOLOGY_TEMPLATE_PATH]: 'kind: ConfigMap\nmetadata:\n  name: mine\n' })
    expect(planTopology(files).status).toBe('hand-written')
    expect(regenerateTopology(files)).toBe(files)
  })

  it('removes its own file when nothing is bound any more, but not when the descriptor cannot be read', () => {
    const files = regenerateTopology(chartOf(chain, ['a', 'b', 'c']))
    const unbound = regenerateTopology({ ...files, 'templates/a.yaml': 'kind: ConfigMap\n', 'templates/b.yaml': 'kind: ConfigMap\n', 'templates/c.yaml': 'kind: ConfigMap\n' })
    expect(TOPOLOGY_TEMPLATE_PATH in unbound).toBe(false)
    const broken = { ...files, [ARCHITECTURE_TEMPLATE_PATH]: 'not a descriptor' }
    expect(regenerateTopology(broken)).toBe(broken)
  })

  it('comes with every write to a held chart (regenerateArchitecture)', () => {
    const written = regenerateArchitecture(chartOf(chain, ['a', 'b', 'c']))
    expect(written[TOPOLOGY_TEMPLATE_PATH]).toContain('krateo.io/topology: "true"')
  })
})

describe('a template the builder places', () => {
  it('carries the annotation for its own node, so it is bound from the start', () => {
    const template = placedTemplate({ apiVersion: 'v1', class: 'native', id: 'cache', kind: 'ConfigMap' }, { spec: null })
    expect(carriesAnnotation(template, 'cache')).toBe(true)
    // CONTROL: and not for another id.
    expect(carriesAnnotation(template, 'other')).toBe(false)
  })
})
