/** A Progress needs `percent` or `segments`: with segments `percent` draws nothing, so it must not be required. */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

import Ajv from 'ajv'
import { load } from 'js-yaml'
import { describe, expect, it } from 'vitest'

type Schema = { properties: { spec: { properties: { widgetData: object } } } }
const schema = JSON.parse(readFileSync(join(__dirname, 'Progress.schema.json'), 'utf8')) as Schema
const validate = new Ajv({ strict: false }).compile(schema.properties.spec.properties.widgetData)

const SEGMENT = { color: 'green', label: '6 Ready', percent: 100 }

describe('Progress widgetData requires percent or segments', () => {
  it('accepts percent alone', () => { expect(validate({ percent: 40 })).toBe(true) })
  it('accepts segments alone', () => { expect(validate({ segments: [SEGMENT] })).toBe(true) })
  it('accepts both (segments win)', () => { expect(validate({ percent: 40, segments: [SEGMENT] })).toBe(true) })
  it('rejects neither', () => { expect(validate({ label: 'x' })).toBe(false) })

  it('the CRD says the same: anyOf, and percent is not required', () => {
    const crd = load(readFileSync(join(__dirname, '../../../../helm/frontend-crds/templates/Progress.crd.yaml'), 'utf8')) as {
      spec: { versions: Array<{ schema: { openAPIV3Schema: { properties: { spec: { properties: { widgetData: { anyOf?: unknown; required?: string[] } } } } } } }> }
    }
    const { widgetData } = crd.spec.versions[0].schema.openAPIV3Schema.properties.spec.properties
    expect(widgetData.anyOf).toEqual([{ required: ['percent'] }, { required: ['segments'] }])
    expect(widgetData.required ?? []).not.toContain('percent')
  })
})
