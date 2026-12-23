import type { JSONSchema4 } from 'json-schema'
import { describe, expect, it } from 'vitest'

import { requiredFields } from './outlineModel'
import { startedBy } from './schemaRules'

// An OPTIONAL object with a required field and a setting that has a default: what the schema puts in it does not start it.
const schema: JSONSchema4 = {
  properties: {
    name: { type: 'string' },
    source: { properties: { mode: { default: 'auto', type: 'string' }, region: { type: 'string' }, target: { type: 'string' } }, required: ['target'], type: 'object' },
  },
  required: ['name'],
  type: 'object',
}
const left = (values: unknown) => requiredFields({ hidden: [], hide: [], schema, values }).filter((field) => !field.filled).map((field) => field.path.join('.'))

describe('required fields of an optional object', () => {
  it('count nothing while the object holds only what the schema gave it', () => {
    expect(left({ name: '', source: { mode: 'auto' } })).toEqual(['name'])
  })

  it('count nothing while the object is absent or empty', () => {
    expect(left({ name: '' })).toEqual(['name'])
    expect(left({ name: '', source: {} })).toEqual(['name'])
    expect(left({ name: '', source: null })).toEqual(['name'])
  })

  it('count as soon as a field of it is filled with something else than its default', () => {
    expect(left({ name: '', source: { mode: 'auto', region: 'eu' } })).toEqual(['name', 'source.target'])
    expect(left({ name: '', source: { mode: 'manual' } })).toEqual(['name', 'source.target'])
  })

  it('count under a required object, as before', () => {
    const required = { ...schema, required: ['name', 'source'] }
    expect(requiredFields({ hidden: [], hide: [], schema: required, values: { name: 'a' } }).map((field) => field.path.join('.'))).toContain('source.target')
  })
})

describe('startedBy', () => {
  it('is false for empties and for values equal to their default', () => {
    expect(startedBy(undefined, undefined)).toBe(false)
    expect(startedBy({}, undefined)).toBe(false)
    expect(startedBy({ a: '', b: [] }, undefined)).toBe(false)
    expect(startedBy({ a: 'x' }, { a: 'x' })).toBe(false)
    expect(startedBy([{ n: 'a' }], [{ n: 'a' }])).toBe(false)
  })

  it('is true for a value the default does not have, or an entry added or changed in a list', () => {
    expect(startedBy({ a: 'y' }, { a: 'x' })).toBe(true)
    expect(startedBy({ b: 'z' }, { a: 'x' })).toBe(true)
    expect(startedBy([{ n: 'a' }, { n: 'b' }], [{ n: 'a' }])).toBe(true)
    expect(startedBy([{ n: 'c' }], [{ n: 'a' }])).toBe(true)
  })
})
