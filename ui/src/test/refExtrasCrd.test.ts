/**
 * EVERY WIDGET CRD ACCEPTS `extras` ON A REF. A resourcesRefs entry (`spec.resourcesRefs.items[]`,
 * literal values) and a resourcesRefsTemplate entry (`spec.resourcesRefsTemplate[].template`, jq
 * values) can carry `extras` for the child they resolve to. Without the field in the CRD the apiserver
 * PRUNES it on admission and the feature is inert, so this reads the generated CRDs themselves and
 * closes every object the way the apiserver does (test/widgetExamples.test.ts). An unknown key is still
 * an error, and a value that is not a string is too.
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

import Ajv from 'ajv'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

const CRDS = join(__dirname, '..', '..', '..', 'helm', 'frontend-crds', 'templates')

type JsonSchema = { [key: string]: unknown; properties?: Record<string, JsonSchema>; items?: JsonSchema }
type Crd = { spec: { names: { kind: string }; versions: Array<{ schema: { openAPIV3Schema: JsonSchema } }> } }

const closed = (schema: JsonSchema): JsonSchema => {
  const out: JsonSchema = { ...schema }
  if (out.properties) {
    out.properties = Object.fromEntries(Object.entries(out.properties).map(([key, value]) => [key, closed(value)]))
    if (out.additionalProperties === undefined && !out['x-kubernetes-preserve-unknown-fields']) { out.additionalProperties = false }
  }
  if (out.items) { out.items = closed(out.items) }
  if (out.additionalProperties && typeof out.additionalProperties === 'object') { out.additionalProperties = closed(out.additionalProperties as JsonSchema) }
  return out
}

const withRefs = readdirSync(CRDS).filter((file) => file.endsWith('.crd.yaml')).flatMap((file) => {
  const crd = load(readFileSync(join(CRDS, file), 'utf8')) as Crd
  const { versions } = crd.spec
  const spec = versions[versions.length - 1].schema.openAPIV3Schema.properties?.spec?.properties
  return spec?.resourcesRefs && spec.resourcesRefsTemplate ? [{ kind: crd.spec.names.kind, refs: closed(spec.resourcesRefs), template: closed(spec.resourcesRefsTemplate) }] : []
})

const ref = { apiVersion: 'widgets.templates.krateo.io/v1beta1', id: 'tile', name: 'currency-tile', namespace: 'ns', resource: 'panels', verb: 'GET' }
const template = (extras: unknown) => [{ iterator: '.currencies[]', template: { ...ref, extras, id: '.code' } }]
const literal = (extras: unknown) => ({ items: [{ ...ref, extras }] })
const ajv = new Ajv({ strict: false })

describe('the widget CRDs accept extras on both ref shapes', () => {
  it('covers every widget kind that has refs', () => {
    expect(withRefs.length).toBeGreaterThan(40)
  })

  it.each(withRefs.map((entry) => [entry.kind, entry] as const))('%s', (_kind, entry) => {
    const forTemplate = ajv.compile(entry.template)
    const forRefs = ajv.compile(entry.refs)
    expect(forTemplate(template({ currency: '.code' }))).toBe(true)
    expect(forRefs(literal({ currency: 'EUR' }))).toBe(true)
    // an entry without extras is as valid as it was
    expect(forTemplate(template(undefined))).toBe(true)
    expect(forRefs(literal(undefined))).toBe(true)
    // the template stays closed: an unknown key is an error, and an extras value must be a string
    expect(forTemplate([{ template: { ...ref, bogus: 'x' } }])).toBe(false)
    expect(forTemplate(template({ currency: 5 }))).toBe(false)
    expect(forRefs(literal({ currency: 5 }))).toBe(false)
  })
})
