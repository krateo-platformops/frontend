import { describe, expect, it } from 'vitest'

import type { ChartArchitecture, ResourceNode } from './architecture'
import { chartReadiness } from './chartReadiness'

const node = (id: string, extra: Partial<ResourceNode> = {}): ResourceNode => ({
  apiVersion: 'compute.cnrm.cloud.google.com/v1beta1',
  class: 'custom',
  id,
  kind: 'ComputeNetwork',
  template: `templates/${id}.yaml`,
  ...extra,
})

const chart = (resources: ResourceNode[]): ChartArchitecture => ({
  apiVersion: 'architecture.krateo.io/v1alpha1',
  chart: 'gcp-virtual-machine',
  kind: 'ChartArchitecture',
  resources,
})

const schema = JSON.stringify({ properties: { a: {}, b: {}, c: {} }, required: ['a', 'b'], type: 'object' })
const row = (criterion: string, rows: ReturnType<typeof chartReadiness>) =>
  [...rows.required, ...rows.optional].find((entry) => entry.criterion === criterion)!

describe('chartReadiness', () => {
  it('lists the four checks that exist today, and contract v2 apart', () => {
    const result = chartReadiness(chart([node('a')]), {})
    expect(result.required.map((entry) => entry.criterion)).toEqual(['outcome', 'readiness', 'prerequisites', 'schema'])
    expect(result.optional.map((entry) => entry.criterion)).toEqual(['contract'])
  })

  describe('outcome', () => {
    it('is met by two or more resources with a dependency between them', () => {
      const result = chartReadiness(chart([node('a'), node('b', { dependsOn: [{ ref: 'a' }] })]), {})
      expect(row('outcome', result)).toMatchObject({ state: 'met', values: { count: 2 } })
    })

    it('is not met by a single resource', () => {
      expect(row('outcome', chartReadiness(chart([node('a')]), {}))).toMatchObject({ state: 'unmet', variant: 'single' })
    })

    it('is not met when nothing depends on anything', () => {
      expect(row('outcome', chartReadiness(chart([node('a'), node('b')]), {}))).toMatchObject({ state: 'unmet', variant: 'unwired' })
    })

    it('does not count a shim, which sits outside the sequence', () => {
      const result = chartReadiness(chart([node('a'), node('legacy', { dependsOn: [{ ref: 'a' }], lifecycle: 'shim' })]), {})
      expect(row('outcome', result)).toMatchObject({ state: 'unmet', variant: 'single' })
    })

    it('is unchecked, not failed, when the chart has no architecture file', () => {
      expect(row('outcome', chartReadiness(null, {})).state).toBe('unchecked')
    })
  })

  describe('readiness declared', () => {
    it('counts a readyWhen, and the default a native or composition kind already has', () => {
      const result = chartReadiness(chart([
        node('a', { readyWhen: '.status.ready' }),
        node('deploy', { apiVersion: 'apps/v1', class: 'native', kind: 'Deployment' }),
        node('comp', { class: 'composition' }),
      ]), {})
      expect(row('readiness', result)).toMatchObject({ state: 'met', values: { declared: 3, total: 3 } })
    })

    it('names the resource that has none, and offers to select it', () => {
      const result = chartReadiness(chart([node('a', { readyWhen: '.status.ready' }), node('instance')]), {})
      expect(row('readiness', result)).toMatchObject({
        fix: { id: 'instance', kind: 'node' },
        state: 'unmet',
        values: { declared: 1, ids: 'instance', total: 2 },
        variant: 'one',
      })
    })

    it('lists every resource that has none, and selects the first', () => {
      const result = row('readiness', chartReadiness(chart([node('a'), node('b'), node('c', { readyWhen: '.status.ready' })]), {}))
      expect(result).toMatchObject({ fix: { id: 'a', kind: 'node' }, values: { ids: 'a, b' }, variant: 'many' })
    })
  })

  describe('values schema authored', () => {
    it('counts the inputs and the required ones', () => {
      expect(row('schema', chartReadiness(null, { 'values.schema.json': schema }))).toMatchObject({ state: 'met', values: { inputs: 3, required: 2 } })
    })

    it('is not met without the file, with invalid JSON, or with no properties', () => {
      expect(row('schema', chartReadiness(null, {}))).toMatchObject({ state: 'unmet', variant: 'absent' })
      expect(row('schema', chartReadiness(null, { 'values.schema.json': '{' }))).toMatchObject({ state: 'unmet', variant: 'invalid' })
      expect(row('schema', chartReadiness(null, { 'values.schema.json': '{"type":"object"}' }))).toMatchObject({ state: 'unmet', variant: 'empty' })
    })

    it('offers the form editor when it is not met', () => {
      expect(row('schema', chartReadiness(null, {})).fix).toEqual({ kind: 'form' })
    })
  })

  describe('prerequisites declared', () => {
    const chartYaml = (annotations: string) => `apiVersion: v2\nname: demo\nversion: 0.1.0\n${annotations}`

    it('is met when Chart.yaml declares krateo.io/requires-*, naming the components (a -reason is a note, not a need)', () => {
      const files = { 'Chart.yaml': chartYaml('annotations:\n  krateo.io/requires-core-provider: ">=0.30"\n  krateo.io/requires-core-provider-reason: "kinds"\n  krateo.io/requires-snowplow: ">=1"\n') }
      expect(row('prerequisites', chartReadiness(chart([node('a')]), files))).toMatchObject({ state: 'met', values: { components: 'core-provider, snowplow' }, variant: 'met' })
    })

    it('is not met when the chart places custom kinds and declares nothing, naming their groups and opening Chart.yaml', () => {
      const result = row('prerequisites', chartReadiness(chart([node('a'), node('b', { apiVersion: 'sql.cnrm.cloud.google.com/v1beta1' })]), { 'Chart.yaml': chartYaml('') }))
      expect(result).toMatchObject({ fix: { kind: 'file', path: 'Chart.yaml' }, state: 'unmet', variant: 'missing' })
      expect(result.values.groups).toBe('compute.cnrm.cloud.google.com, sql.cnrm.cloud.google.com')
    })

    it('is met, needing nothing, for a chart of native kinds only', () => {
      const result = chartReadiness(chart([node('d', { apiVersion: 'apps/v1', class: 'native', kind: 'Deployment' })]), { 'Chart.yaml': chartYaml('') })
      expect(row('prerequisites', result)).toMatchObject({ state: 'met', variant: 'none-needed' })
    })

    it('is unchecked without an architecture file and without a declaration', () => {
      expect(row('prerequisites', chartReadiness(null, {})).state).toBe('unchecked')
    })
  })

  describe('platform contract v2 (optional)', () => {
    const sections = ['blueprint', 'identity', 'roleMapping', 'capabilities', 'sso', 'usage', 'health', 'tagging', 'ticketing']
    const stanza = (names: string[], version = 'v2') => `blueprintContract:\n  version: ${version}\n${names.map((name) => `  ${name}: {}`).join('\n')}\n`

    it('is met with every section and version v2', () => {
      expect(row('contract', chartReadiness(null, { 'values.yaml': stanza(sections) }))).toMatchObject({ state: 'met', values: { total: 9 } })
    })

    it('counts the sections present and names the missing ones', () => {
      expect(row('contract', chartReadiness(null, { 'values.yaml': stanza(['blueprint', 'identity', 'sso']) }))).toMatchObject({
        state: 'partial',
        values: { missing: 'roleMapping, capabilities, usage, health, tagging, ticketing', present: 3, total: 9 },
        variant: 'missing',
      })
    })

    it('says so when every section is there but the version is not v2', () => {
      expect(row('contract', chartReadiness(null, { 'values.yaml': stanza(sections, 'v1') }))).toMatchObject({ state: 'partial', variant: 'version' })
    })

    it('says it is not adopted, or that it is the deprecated v1 key', () => {
      expect(row('contract', chartReadiness(null, { 'values.yaml': 'name: vm\n' }))).toMatchObject({ state: 'partial', variant: 'absent' })
      expect(row('contract', chartReadiness(null, { 'values.yaml': 'serviceContract:\n  version: v1\n' }))).toMatchObject({ variant: 'legacy' })
    })

    it('is never a failure: it is optional and not part of a badge', () => {
      expect(chartReadiness(null, {}).required.map((entry) => entry.criterion)).not.toContain('contract')
    })
  })
})
