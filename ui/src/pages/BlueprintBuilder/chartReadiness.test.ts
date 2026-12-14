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

  it('never claims what it cannot read: prerequisites and contract v2 are unchecked, not failed', () => {
    const result = chartReadiness(chart([node('a'), node('b', { dependsOn: [{ ref: 'a' }] })]), { 'values.schema.json': schema })
    expect(row('prerequisites', result).state).toBe('unchecked')
    expect(row('contract', result).state).toBe('unchecked')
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
})
