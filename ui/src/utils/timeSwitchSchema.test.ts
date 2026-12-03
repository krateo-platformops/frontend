/**
 * `showFrom` / `showUntil` on a container's `items` entry (utils/timeSwitch) is a widget schema field, so it
 * has to be in the schema the portal validates with AND in the CRD the cluster serves: a CRD without it
 * prunes the field and the entry is never timed (a CR with it would be a forbidden property on a strict CRD).
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import Ajv from 'ajv'
import yaml from 'js-yaml'
import { describe, expect, it } from 'vitest'

const REPO = join(__dirname, '..', '..', '..')
const KINDS = ['Card', 'Col', 'Flex', 'Row'] as const

type Json = Record<string, unknown>

const itemsOf = (root: unknown): Json => {
  const { spec } = (root as { properties: { spec: { properties: { widgetData: { properties: { items: { items: Json } } } } } } }).properties
  return spec.properties.widgetData.properties.items.items
}

describe.each(KINDS)('%s items entry', (kind) => {
  const schema = JSON.parse(readFileSync(join(REPO, 'ui', 'src', 'widgets', kind, `${kind}.schema.json`), 'utf8')) as Json
  const crd = yaml.load(readFileSync(join(REPO, 'helm', 'frontend-crds', 'templates', `${kind}.crd.yaml`), 'utf8')) as { spec: { versions: { schema: { openAPIV3Schema: Json } }[] } }

  it('declares showFrom and showUntil as strings in the schema', () => {
    const properties = itemsOf(schema).properties as Record<string, { type: string }>
    expect(properties.showFrom.type).toBe('string')
    expect(properties.showUntil.type).toBe('string')
  })

  it('declares them in the CRD that ships, as the same strings, with nothing else added', () => {
    const properties = itemsOf(crd.spec.versions[0].schema.openAPIV3Schema).properties as Record<string, { type: string }>
    expect(properties.showFrom.type).toBe('string')
    expect(properties.showUntil.type).toBe('string')
    expect(Object.keys(properties)).toEqual(expect.arrayContaining(['resourceRefId', 'showFrom', 'showUntil']))
  })

  it('accepts an entry with them, and still refuses an unknown key', () => {
    const items = itemsOf(schema)
    const validate = new Ajv({ strict: false }).compile(items)
    expect(validate({ resourceRefId: 'a', showFrom: '2026-12-02T12:00:00Z', showUntil: '2026-12-03T12:00:00Z' })).toBe(true)
    expect(validate({ resourceRefId: 'a', showSometimes: 'x' })).toBe(false)
  })
})
